import { useLayoutEffect, useRef } from 'react';

/**
 * Side-avatar squircle bubbles, adapted from LemonSlice's shipped bubble
 * renderer: per-bubble SDF superellipse (exponent 4) with iridescent rim and
 * procedural bloom. Positions/sizes are read from the DOM thumb buttons each
 * frame (so framer-motion suck-in/hover transforms carry over), and pointer
 * proximity expands rim/bloom (their hover model).
 */

const bubbleVertex = `
attribute vec2 a_quad;
uniform vec2 u_resolution;
uniform vec2 u_center;
uniform vec2 u_halfExtent;
varying vec2 v_local;
void main() {
  vec2 posPx = u_center + a_quad * u_halfExtent;
  gl_Position = vec4(
    posPx.x / u_resolution.x * 2.0 - 1.0,
    1.0 - posPx.y / u_resolution.y * 2.0,
    0.0,
    1.0
  );
  v_local = vec2(a_quad.x, -a_quad.y) * u_halfExtent;
}
`;

const bubbleFragment = `
  #extension GL_OES_standard_derivatives : enable
  // The animation clock is seconds since mount, and mediump is half precision on
  // Apple GPUs  at a few hundred seconds every sine phase would freeze.
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif

  varying vec2 v_local;

  uniform sampler2D u_media;
  /** Cover-fit of the source into the frame the morph currently has. */
  uniform vec2 u_mediaScale;
  uniform vec2 u_mediaOffset;
  /** 1 when a frame has been uploaded; below that the bubble draws as empty glass. */
  uniform float u_mediaReady;

  /**
   * Half size and corner radius of the silhouette, in device px. One rounded box
   * covers the whole family: a circle is the case where the corner radius reaches the
   * half size, so the bubble becomes the playback card by animating these two alone.
   */
  uniform vec2 u_half;
  uniform float u_corner;
  /**
   * 0 = circular-corner rounded box. 1 = superellipse of exponent u_squircleN
   * filling the same box. Figma's corner-smoothing slider tops out at 100%,
   * which is the squircle: exponent 4.
   */
  uniform float u_squircle;
  uniform float u_squircleN;
  /**
   * Inverse of the squash, as a symmetric 22. Applied to the sample point before the
   * SDF, so squash costs no extra shape code and  being symmetric  carries no
   * rotation: a bubble stretching along its direction of travel cannot spin, and
   * neither can the card.
   */
  uniform mat2 u_deform;
  /** 0 = bubble, 1 = card. Fades the glass out; the card is meant to be read. */
  uniform float u_rect;
  uniform float u_opacity;

  /** Refraction exponent and the LiquidGlass f(x) curve (a, b, c, d). */
  uniform float u_fPower;
  uniform vec4 u_glass;
  /** Radial R/B split at the rim. */
  uniform float u_dispersion;
  /** Specular sheen weight across the top of the sphere. */
  uniform float u_sheen;

  /** 01 inward-only silhouette wobble, and its lobe density around the rim. */
  uniform float u_wobble;
  uniform float u_wobbleFreq;
  /** Iridescent inner rim: strength, additive glow, falloff length in px. */
  uniform float u_rim;
  uniform float u_rimBoost;
  uniform float u_rimInnerPx;
  /** Bloom just outside the silhouette, and its falloff length in px. */
  uniform float u_bloom;
  uniform float u_bloomPx;

  /** Animation clock, already scaled by the caller, plus a per-bubble phase. */
  uniform float u_time;
  uniform float u_seed;

  const float M_E = 2.718281828459045;
  const float DISPERSION_SPREAD = 0.010;
  const float DISPERSION_REACH = 0.22;
  const vec3 LENS_COOL = vec3(0.80, 0.90, 1.12);
  const vec3 LENS_WARM = vec3(1.12, 0.96, 0.82);

  float rand(vec2 co) {
    return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
  }

  /** LiquidGlass f(x) = 1 - b * pow(c*e, -d*x - a). */
  float glassCurve(float x) {
    return 1.0 - u_glass.y * pow(u_glass.z * M_E, -u_glass.w * x - u_glass.x);
  }

  /** iq: https://iquilezles.org/articles/distfunctions2d/ */
  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  /** Lam curve. n = 2 is an ellipse; n = 4 is the squircle (Figma smoothing at 100%). */
  float sdSuperellipse(vec2 p, vec2 b, float n) {
    vec2 q = abs(p) / max(b, vec2(1e-3));
    float m = max(n, 2.0);
    float v = pow(pow(q.x, m) + pow(q.y, m), 1.0 / m);
    return (v - 1.0) * min(b.x, b.y);
  }

  /**
   * Cool cyan-blue  warm amber around a near-white core, plus a faint magenta/green
   * second harmonic  the dispersion axis of a coated lens rather than a full hue sweep.
   */
  vec3 lensSpectrum(float phase) {
    vec3 col = vec3(0.84, 0.91, 1.03) + vec3(0.28, 0.02, -0.26) * cos(phase);
    col += vec3(0.10, -0.05, 0.12) * cos(2.0 * phase + 1.2);
    return max(col, vec3(0.0));
  }

  vec2 sampleMedia(vec2 unit) {
    vec2 uv = vec2(0.5 + unit.x * 0.5, 0.5 - unit.y * 0.5);
    return uv * u_mediaScale + u_mediaOffset;
  }

  /** Premultiplied halo outside the silhouette, driven only by angle so no shapes leak into it. */
  vec4 outerBloom(float angle, float dPx) {
    float reach = max(u_bloomPx, 1.0);
    float vary = 1.0
      + 0.22 * sin(2.0 * angle + u_time * 0.5 + u_seed)
      + 0.12 * sin(5.0 * angle - u_time * 0.31);
    reach *= clamp(vary, 0.65, 1.45);

    float amp = u_bloom * exp(-dPx / reach) * (1.0 - smoothstep(0.0, reach * 2.4, dPx));
    if (amp <= 0.002) return vec4(0.0);

    vec3 tint = mix(vec3(1.0), lensSpectrum(angle + u_time * 0.38 + u_seed), 0.45);
    float bright = 0.62 + 0.16 * sin(3.0 * angle - u_time * 0.42);
    // A long, low-alpha ramp lands on very few 8-bit levels; dither by ~ LSB.
    amp = max(amp + (rand(gl_FragCoord.xy) - 0.5) / 255.0, 0.0);
    return vec4(tint * bright * amp, amp) * u_opacity;
  }

  void main() {
    // The squash lives entirely in this one transform. Everything downstream is the
    // undeformed shape, so nothing has to know the bubble is being stretched.
    vec2 p = u_deform * v_local;
    float scalePx = min(u_half.x, u_half.y);
    /** Every ripple, fringe and highlight is keyed to this, so none of them turn. */
    float angle = atan(v_local.y, v_local.x);

    float lobes = max(u_wobbleFreq, 0.05);
    float w =
      sin(lobes * 3.0 * angle + u_time * 0.55 + u_seed) * 0.5 +
      sin(lobes * 5.0 * angle - u_time * 0.42 + u_seed * 1.7) * 0.32 +
      sin(lobes * 2.0 * angle + u_time * 0.20 + u_seed * 2.3) * 0.18;
    // Added to the distance rather than the radius, so the ripple works on any
    // silhouette in the family and only ever eats inward. A card has no rim to
    // ripple, so it leaves with the morph.
    float pinchPx =
      u_wobble * (1.0 - u_rect) * (0.016 + 0.030 * (w * 0.5 + 0.5)) * scalePx;
    float d = mix(
      sdRoundedBox(p, u_half, u_corner),
      sdSuperellipse(p, u_half, u_squircleN),
      clamp(u_squircle, 0.0, 1.0)
    ) + pinchPx;

    float aa = max(fwidth(d), 1e-4);
    float edgeAlpha = 1.0 - smoothstep(-aa, aa, d);
    if (edgeAlpha <= 0.001) {
      gl_FragColor = u_bloom > 0.001 ? outerBloom(angle, d) : vec4(0.0);
      return;
    }

    float depth = max(-d, 0.0) / max(scalePx, 1.0);
    // The card is the one state meant to be read, not looked through: refraction, the
    // edge sheen and the fringing all go with the morph, so the clip plays flat.
    float glassT = 1.0 - u_rect;
    float refract = pow(max(glassCurve(depth), 0.0001), u_fPower * glassT);
    // The picture is mapped into the silhouette's own box, so the squash warps it
    // exactly as much as it warps the glass.
    vec2 frameUnit = p / max(u_half, vec2(1.0));
    vec2 refracted = frameUnit * refract;

    float frameRho = length(frameUnit);
    vec3 color;
    if (u_mediaReady < 0.5) {
      color = vec3(0.06, 0.07, 0.09);
    } else if (u_dispersion * glassT > 0.001) {
      // Each channel refracts by a slightly different amount. Split along the radial
      // axis and fade inward: the rim is where the refraction gradient is steepest.
      vec2 radial = frameRho > 1e-4 ? frameUnit / frameRho : vec2(0.0);
      float rimT = 1.0 - smoothstep(0.0, DISPERSION_REACH, depth);
      vec2 offset = radial * DISPERSION_SPREAD * u_dispersion * glassT * rimT;
      color = vec3(
        texture2D(u_media, sampleMedia(refracted + offset)).r,
        texture2D(u_media, sampleMedia(refracted)).g,
        texture2D(u_media, sampleMedia(refracted - offset)).b
      );
    } else {
      color = texture2D(u_media, sampleMedia(refracted)).rgb;
    }

    // Sheen runs along one axis of the sphere and tints the shaded half, so the bubble
    // reads as a lit ball instead of a flat porthole. Measured off the distance field,
    // so it works the same on a circle and on a card.
    float lit = sin(angle - 0.5);
    float edge = (1.0 - smoothstep(0.0, 0.45, depth)) * glassT;
    color *= 1.0 + u_sheen * lit * edge;
    color *= mix(vec3(1.0), mix(LENS_COOL, LENS_WARM, 0.5 + 0.5 * lit), 0.6 * edge);

    if (u_rim > 0.001) {
      float edgePx = max(-d, 0.0);
      float wobbleBand = clamp(
        1.0 + 0.5 * (
          sin(4.0 * angle + u_time * 1.05 + u_seed) * 0.5 +
          sin(11.0 * angle - u_time * 0.78) * 0.32 +
          sin(19.0 * angle + u_time * 1.40) * 0.18
        ),
        0.42,
        1.9
      );
      float innerPx = max(u_rimInnerPx * wobbleBand, 0.5);
      float band = exp(-edgePx / innerPx) * (1.0 - smoothstep(innerPx, innerPx * 5.0, edgePx));
      // cos(phase) stays continuous where the angle wraps past 2.
      vec3 irid = mix(vec3(1.0), lensSpectrum(angle + edgePx * 0.07 + u_time * 0.38), 0.72);
      // The rim line itself stays a white specular; fringes separate out falling inward.
      irid = mix(irid, vec3(1.0), 0.5 * exp(-edgePx / max(innerPx * 0.3, 0.5)));
      float amp = clamp(band * u_rim, 0.0, 1.0);
      color = mix(color, color * irid + irid * u_rimBoost, amp);
    }

    float alpha = edgeAlpha * u_opacity;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

// Bubble renderer defaults (source): dispersion off, sheen .22, bloomFrac .18.
const PARAMS = {
  fPower: 1.15, a: 0.7, b: 2.3, c: 5.2, d: 6.9, dispersion: 0, sheen: 0.22,
  rimBoost: 0.34, rimInnerFrac: 0.05, bloomFrac: 0.18, wobbleFreq: 0.85, cropBiasY: 0.08,
};
const SQUIRCLE_N = 4;
const PAD_CSS = 112;

export interface ThumbSpec {
  el: React.RefObject<HTMLElement | null>;
  posterIndex: number;
}

export interface BubbleThumbsCanvasProps {
  thumbs: ThumbSpec[];
  postersRef: React.MutableRefObject<HTMLImageElement[] | null>;
  onGlReady?: (ok: boolean) => void;
}

export default function BubbleThumbsCanvas(props: BubbleThumbsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
    }) as WebGLRenderingContext | null;
    if (!gl || !gl.getExtension('OES_standard_derivatives')) {
      propsRef.current.onGlReady?.(false);
      return undefined;
    }
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('[bubble-thumbs] shader', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, bubbleVertex);
    const fs = compile(gl.FRAGMENT_SHADER, bubbleFragment);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) {
      propsRef.current.onGlReady?.(false);
      return undefined;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[bubble-thumbs] link', gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      propsRef.current.onGlReady?.(false);
      return undefined;
    }
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.useProgram(prog);
    const posLoc = gl.getAttribLocation(prog, 'a_quad');
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const loc = (name: string) => gl.getUniformLocation(prog, name);
    const U = {
      resolution: loc('u_resolution'), center: loc('u_center'), halfExtent: loc('u_halfExtent'),
      media: loc('u_media'), mediaScale: loc('u_mediaScale'), mediaOffset: loc('u_mediaOffset'),
      mediaReady: loc('u_mediaReady'), half: loc('u_half'), corner: loc('u_corner'),
      squircle: loc('u_squircle'), squircleN: loc('u_squircleN'), deform: loc('u_deform'),
      rect: loc('u_rect'), opacity: loc('u_opacity'), fPower: loc('u_fPower'), glass: loc('u_glass'),
      dispersion: loc('u_dispersion'), sheen: loc('u_sheen'), wobble: loc('u_wobble'),
      wobbleFreq: loc('u_wobbleFreq'), rim: loc('u_rim'), rimBoost: loc('u_rimBoost'),
      rimInnerPx: loc('u_rimInnerPx'), bloom: loc('u_bloom'), bloomPx: loc('u_bloomPx'),
      time: loc('u_time'), seed: loc('u_seed'),
    };
    if (U.media) gl.uniform1i(U.media, 0);
    if (U.fPower) gl.uniform1f(U.fPower, PARAMS.fPower);
    if (U.glass) gl.uniform4f(U.glass, PARAMS.a, PARAMS.b, PARAMS.c, PARAMS.d);
    if (U.dispersion) gl.uniform1f(U.dispersion, PARAMS.dispersion);
    if (U.sheen) gl.uniform1f(U.sheen, PARAMS.sheen);
    if (U.rimBoost) gl.uniform1f(U.rimBoost, PARAMS.rimBoost);
    if (U.wobbleFreq) gl.uniform1f(U.wobbleFreq, PARAMS.wobbleFreq);
    if (U.deform) gl.uniformMatrix2fv(U.deform, false, new Float32Array([1, 0, 0, 1]));
    if (U.rect) gl.uniform1f(U.rect, 1);
    if (U.squircle) gl.uniform1f(U.squircle, 1);
    if (U.squircleN) gl.uniform1f(U.squircleN, SQUIRCLE_N);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let canvasW = 0, canvasH = 0;
    const resize = () => {
      const r = host.getBoundingClientRect();
      const padCss = Math.max(
        0,
        Math.min(
          PAD_CSS,
          (window.innerWidth - r.width) / 2 - 4,
          (window.innerHeight - r.height) / 2 - 4,
        ),
      );
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasW = Math.max(1, Math.round((r.width + padCss * 2) * dpr));
      canvasH = Math.max(1, Math.round((r.height + padCss * 2) * dpr));
      canvas.style.width = `${r.width + padCss * 2}px`;
      canvas.style.height = `${r.height + padCss * 2}px`;
      if (canvas.width !== canvasW || canvas.height !== canvasH) {
        canvas.width = canvasW;
        canvas.height = canvasH;
      }
    };
    resize();
    propsRef.current.onGlReady?.(true);
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener('resize', resize);

    const pointer = { x: -9999, y: -9999 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let visible = true;
    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    });
    io.observe(host);

    interface TexEntry { tex: WebGLTexture; aspect: number; ready: boolean }
    const texCache = new Map<HTMLImageElement, TexEntry>();
    const getTex = (img: HTMLImageElement | null): TexEntry | null => {
      if (!img) return null;
      let entry = texCache.get(img);
      if (!entry) {
        const tex = gl.createTexture();
        if (!tex) return null;
        entry = { tex, aspect: 1, ready: false };
        texCache.set(img, entry);
      }
      if (!entry.ready && img.complete && img.naturalWidth > 0) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, entry.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          entry.aspect = img.naturalWidth / img.naturalHeight;
          entry.ready = true;
        } catch {
          entry.ready = false;
        }
      }
      return entry;
    };

    const hoverT = new Map<number, number>();
    let raf = 0;
    let lastT = performance.now();
    let timeAccum = 0;
    const IDENTITY = new Float32Array([1, 0, 0, 1]);

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
      lastT = now;
      if (!visible || !canvasW) return;
      if (!reduced) timeAccum = (timeAccum + dt) % 3600;
      const P = propsRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cr = canvas.getBoundingClientRect();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvasW, canvasH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      if (U.resolution) gl.uniform2f(U.resolution, canvasW, canvasH);
      if (U.time) gl.uniform1f(U.time, timeAccum);
      if (U.deform) gl.uniformMatrix2fv(U.deform, false, IDENTITY);

      P.thumbs.forEach((thumb, i) => {
        const el = thumb.el.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const opacity = parseFloat(getComputedStyle(el).opacity || '1');
        if (opacity <= 0.002) return;
        const cxCss = r.left + r.width / 2 - cr.left;
        const cyCss = r.top + r.height / 2 - cr.top;
        const halfX = (r.width / 2) * dpr;
        const halfY = (r.height / 2) * dpr;
        const minHalf = Math.min(halfX, halfY);

        // Pointer proximity -> rim/bloom expansion (source hover model).
        const dist = Math.hypot(pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
        const proxTarget = reduced ? 0 : Math.max(0, 1 - (dist - r.width / 2) / (2.2 * (r.width / 2)));
        const prevT = hoverT.get(i) ?? 0;
        const T = prevT + (proxTarget - prevT) * (1 - Math.exp(-dt / 0.12));
        hoverT.set(i, T);

        const rimScale = 1 + 2.4 * T;
        const bloomScale = 1 + 1.1 * T;
        const bloomPx = PARAMS.bloomFrac * minHalf * bloomScale;
        const bloom = (0.16 + 0.16 * T) * opacity;
        const img = P.postersRef.current?.[thumb.posterIndex] ?? null;
        const entry = getTex(img);

        const frameA = halfX / Math.max(halfY, 1);
        let scaleX = 1, scaleY = 1, offsetX = 0, offsetY = 0;
        const srcA = entry?.aspect ?? 1;
        if (srcA > frameA) {
          scaleX = frameA / srcA;
          offsetX = (1 - scaleX) * 0.5;
        } else {
          scaleY = srcA / frameA;
          offsetY = (1 - scaleY) * PARAMS.cropBiasY;
        }

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, entry?.tex ?? null);
        if (U.center) gl.uniform2f(U.center, cxCss * dpr, cyCss * dpr);
        if (U.halfExtent) {
          const pad = 2 + (bloom > 0.001 ? 2.6 * bloomPx : 0);
          gl.uniform2f(U.halfExtent, halfX + pad, halfY + pad);
        }
        if (U.half) gl.uniform2f(U.half, halfX, halfY);
        if (U.corner) gl.uniform1f(U.corner, minHalf);
        if (U.opacity) gl.uniform1f(U.opacity, opacity);
        if (U.wobble) gl.uniform1f(U.wobble, 0);
        if (U.rim) gl.uniform1f(U.rim, (0.7 + 0.3 * T) * opacity);
        if (U.rimInnerPx) gl.uniform1f(U.rimInnerPx, PARAMS.rimInnerFrac * minHalf * rimScale);
        if (U.bloom) gl.uniform1f(U.bloom, bloom);
        if (U.bloomPx) gl.uniform1f(U.bloomPx, bloomPx);
        if (U.seed) gl.uniform1f(U.seed, (2.39996 * i) % (2 * Math.PI));
        if (U.mediaScale) gl.uniform2f(U.mediaScale, scaleX, scaleY);
        if (U.mediaOffset) gl.uniform2f(U.mediaOffset, offsetX, offsetY);
        if (U.mediaReady) gl.uniform1f(U.mediaReady, entry?.ready ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      });
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      texCache.forEach((e) => gl.deleteTexture(e.tex));
      if (quad) gl.deleteBuffer(quad);
      gl.deleteProgram(prog);
      // No loseContext(): StrictMode remounts reuse this same canvas element.
    };
    // Mount-only driver; reactive inputs flow through propsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-[15] -translate-x-1/2 -translate-y-1/2"
    />
  );
}
