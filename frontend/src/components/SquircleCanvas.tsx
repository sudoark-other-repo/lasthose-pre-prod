import { useLayoutEffect, useRef } from 'react';

/**
 * WebGL squircle stage renderer, adapted from LemonSlice's shipped hero shader:
 * SDF superellipse silhouette (exponent 2 = circle/rounded card, 4 = squircle),
 * JS preset blending (idle squircle -> blurred glass bubble while calling ->
 * flat expanded card when live), separable Gaussian blur pass, LiquidGlass
 * refraction + radial dispersion, iridescent rim ring, procedural outer bloom,
 * and mask-only pointer squash/stretch (media itself never warps).
 * Composite pass blends poster A -> poster B (melt) -> live engine canvas.
 */

const BG = '#142629';

const vertexShader = `
attribute vec2 a_position;
attribute vec2 a_texCoord;
varying vec2 vTexCoord;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  vTexCoord = a_texCoord;
}
`;

const compositeShader = `
precision highp float;
varying vec2 vTexCoord;
uniform sampler2D uPosterA;
uniform sampler2D uPosterB;
uniform sampler2D uLive;
uniform vec2 uPosterAScale;
uniform vec2 uPosterAOffset;
uniform vec2 uPosterBScale;
uniform vec2 uPosterBOffset;
uniform vec2 uLiveScale;
uniform vec2 uLiveOffset;
uniform float uMelt;
uniform float uLiveMix;
uniform float uTime;
uniform vec3 uBg;

float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.0; a*=0.5; } return v; }

vec3 cover(sampler2D tex, vec2 scale, vec2 offset, vec2 uv){
  vec4 c = texture2D(tex, uv * scale + offset);
  return mix(uBg, c.rgb, c.a);
}
void main(){
  vec2 uv = vTexCoord;
  vec3 poster;
  if (uMelt > 0.001 && uMelt < 0.999) {
    float nn = fbm(uv * 2.4 + uTime * 0.03);
    float warp = fbm(uv * 4.08 - uTime * 0.02);
    vec2 g = vec2(nn, warp) - 0.5;
    vec3 colA = cover(uPosterA, uPosterAScale, uPosterAOffset, uv + g * 0.55 * uMelt);
    vec3 colB = cover(uPosterB, uPosterBScale, uPosterBOffset, uv - g * 0.55 * (1.0 - uMelt));
    float m = smoothstep(nn - 0.15, nn + 0.15, uMelt);
    poster = mix(colA, colB, m);
  } else if (uMelt >= 0.999) {
    poster = cover(uPosterB, uPosterBScale, uPosterBOffset, uv);
  } else {
    poster = cover(uPosterA, uPosterAScale, uPosterAOffset, uv);
  }
  vec4 liveTex = texture2D(uLive, uv * uLiveScale + uLiveOffset);
  vec3 live = mix(uBg, liveTex.rgb, liveTex.a);
  gl_FragColor = vec4(mix(poster, live, uLiveMix), 1.0);
}
`;

// Separable 9-tap Pascal Gaussian (wide footprint, fewer banding artifacts than 5-tap).
const blurShader = `
precision mediump float;
varying vec2 vTexCoord;
uniform sampler2D u_image;
uniform vec2 u_texelSize;
uniform vec2 u_direction;
uniform float u_blurRadiusScale;
void main() {
  vec2 uv = vTexCoord;
  vec2 s = u_texelSize * u_direction * u_blurRadiusScale;
  vec3 c = texture2D(u_image, uv).rgb * (70.0 / 256.0);
  c += texture2D(u_image, uv + s * -4.0).rgb * (1.0 / 256.0);
  c += texture2D(u_image, uv + s * -3.0).rgb * (8.0 / 256.0);
  c += texture2D(u_image, uv + s * -2.0).rgb * (28.0 / 256.0);
  c += texture2D(u_image, uv + s * -1.0).rgb * (56.0 / 256.0);
  c += texture2D(u_image, uv + s * 1.0).rgb * (56.0 / 256.0);
  c += texture2D(u_image, uv + s * 2.0).rgb * (28.0 / 256.0);
  c += texture2D(u_image, uv + s * 3.0).rgb * (8.0 / 256.0);
  c += texture2D(u_image, uv + s * 4.0).rgb * (1.0 / 256.0);
  gl_FragColor = vec4(c, 1.0);
}
`;

// Final blit to screen. The extra pass keeps the flip parity constant
// (composite + 4 blur + glass + copy = odd) regardless of blur radius,
// so the image never ends up upside down in the calling state.
const copyShader = `
precision mediump float;
varying vec2 vTexCoord;
uniform sampler2D u_image;
void main() {
  gl_FragColor = texture2D(u_image, vTexCoord);
}
`;

// Final glass pass, adapted from LemonSlice's shipped hero fragment shader.
const glassShader = `
#extension GL_OES_standard_derivatives : enable
precision mediump float;
varying vec2 vTexCoord;

uniform sampler2D u_blurTexture;
uniform vec2 u_canvasPx;
uniform float u_cornerRadiusPx;
/** Lame exponent of the corners: 2 = circular arcs, 4 = squircle. */
uniform float u_cornerExponent;

// LiquidGlass uniforms (adapted from OverShifted/LiquidGlass)
uniform float u_fPower;
uniform float u_a;
uniform float u_b;
uniform float u_c;
uniform float u_d;

uniform float u_noise;
uniform float u_glowWeight;
uniform float u_glowBias;
uniform float u_glowEdge0;
uniform float u_glowEdge1;

/** 0-1: idle hero loading - inner-edge iridescent ring. */
uniform float u_loadingRing;
/** Integral(animSpeed x visibility) dt from JS - phase never jumps when the ring returns. */
uniform float u_ringAnimAccum;
uniform float u_ringStrength;
uniform float u_ringBoost;
uniform float u_ringInnerPx;
uniform float u_ringOuterStartPx;
uniform float u_ringOuterEndPx;
uniform float u_ringNoiseAmp;
/** 0-1 dispersion gate; JS fades it out as the surface expands into the call. */
uniform float u_dispersion;
/** Peak alpha of the bloom outside the silhouette. */
uniform float u_outerGlow;
uniform float u_outerGlowPx;
/** Inward-only radial pinch (x loadingRingT x preset); hero circle only. */
uniform float u_loadingBubble;
uniform float u_loadingBubbleFreq;
/** 0-1 pulse mix from preset. */
uniform float u_loadingBubblePulseAmp;
/** Real loading factor - pulse only while loading. */
uniform float u_loadingBubblePulseLift;
/** Integral 2pi Hz dt for bubble pulse phase. */
uniform float u_bubblePulseAccum;
/** Pointer offset from canvas center (px); idle hero squash/stretch axis. */
uniform vec2 u_pointerOffsetPx;
/** Skew strength (squash/stretch); gated off while expanded. */
uniform float u_pointerSkew;
/** Translate strength as a fraction of bubble radius toward the pointer. */
uniform float u_pointerShift;
/** Shrinks idle mask radius so skew/translate stays inside the canvas. */
uniform float u_shapeInsetPx;
/** Transparent margin (px): circle is inset from the FBO edge by this amount. */
uniform float u_padPx;
/** Normalized content rect inside the padded FBO (mirrored blur sampling). */
uniform vec2 u_contentUvMin;
uniform vec2 u_contentUvSize;

float mirrorUnit(float x) {
  x = mod(x, 2.0);
  return mix(x, 2.0 - x, step(1.0, x));
}
vec2 mirror01(vec2 uv) {
  return vec2(mirrorUnit(uv.x), mirrorUnit(uv.y));
}
vec2 blurSampleUv(vec2 fboUv) {
  vec2 local = (fboUv - u_contentUvMin) / max(u_contentUvSize, vec2(1e-6));
  local = mirror01(local);
  return local * u_contentUvSize + u_contentUvMin;
}

// iq: https://iquilezles.org/articles/distfunctions2d/ - corners are circular in pixel space.
// Rounded box whose corners are Lame curves of exponent n. n = 2 is the usual rounded
// box (a circle when r is the half side); n = 4 with r at the half side is a full squircle.
float sdCornerBox(vec2 p, vec2 b, float r, float n) {
  vec2 q = abs(p) - b + r;
  float rr = max(r, 1e-3);
  vec2 c = max(q, 0.0) / rr;
  float m = max(n, 2.0);
  float corner = rr * pow(pow(c.x, m) + pow(c.y, m), 1.0 / m);
  return min(max(q.x, q.y), 0.0) + corner - r;
}

const float M_E = 2.718281828459045;
const float DISPERSION_SPREAD = 0.009;
const float DISPERSION_REACH = 0.2;
const vec3 LENS_COOL = vec3(0.80, 0.90, 1.12);
const vec3 LENS_WARM = vec3(1.12, 0.96, 0.82);
const float GLOW_TINT_MIX = 0.6;

float f(float x) {
  return 1.0 - u_b * pow(u_c * M_E, -u_d * x - u_a);
}
float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}
vec3 lensSpectrum(float phase) {
  vec3 col = vec3(0.84, 0.91, 1.03) + vec3(0.28, 0.02, -0.26) * cos(phase);
  col += vec3(0.10, -0.05, 0.12) * cos(2.0 * phase + 1.2);
  return max(col, vec3(0.0));
}

/** Procedural bloom outside the silhouette, driven only by angle so no shapes leak into it. */
vec4 outerBloom(vec2 pShape, float d) {
  float reach = max(u_outerGlowPx, 1.0);
  float ang = atan(pShape.y, pShape.x);
  float vary = 1.0 + 0.22 * sin(2.0 * ang + u_ringAnimAccum * 0.5)
                    + 0.12 * sin(5.0 * ang - u_ringAnimAccum * 0.31);
  reach *= clamp(vary, 0.65, 1.45);
  float room = u_padPx / 2.4;
  if (room < 1.0) return vec4(0.0);
  reach = min(reach, room);
  float amp = u_outerGlow * exp(-d / reach) * (1.0 - smoothstep(0.0, reach * 2.4, d));
  if (amp <= 0.002) return vec4(0.0);
  vec3 tint = mix(vec3(1.0), lensSpectrum(ang + u_ringAnimAccum * 0.38), 0.45);
  float bright = 0.62 + 0.16 * sin(3.0 * ang - u_ringAnimAccum * 0.42);
  vec3 col = tint * bright;
  amp = max(amp + (rand(gl_FragCoord.xy) - 0.5) / 255.0, 0.0);
  return vec4(col * amp, amp);
}

float Glow() {
  vec2 ndc = vTexCoord * 2.0 - 1.0;
  return sin(atan(ndc.y, ndc.x) - 0.5);
}

// Mask-only: shift toward pointer, then area-preserving stretch along that axis.
vec2 pointerShapeSpace(vec2 p, float halfMin) {
  vec2 off = u_pointerOffsetPx;
  float mag = length(off);
  if ((u_pointerSkew < 0.001 && u_pointerShift < 0.001) || mag < halfMin * 0.02) {
    return p;
  }
  vec2 dir = off / mag;
  float peak = halfMin * 0.9;
  float reach = smoothstep(0.0, peak, mag) * (1.0 - smoothstep(peak, halfMin * 4.5, mag));
  p -= dir * (halfMin * u_pointerShift * reach);
  if (u_pointerSkew < 0.001) return p;
  vec2 perp = vec2(-dir.y, dir.x);
  float along = dot(p, dir);
  float across = dot(p, perp);
  float k = u_pointerSkew * reach * 0.14;
  float stretch = 1.0 + k;
  along /= stretch;
  across *= stretch;
  return dir * along + perp * across;
}

void main() {
  vec2 halfSize = u_canvasPx * 0.5;
  vec2 contentHalf = max(halfSize - vec2(u_padPx), vec2(1.0));
  float halfMin = min(contentHalf.x, contentHalf.y);
  vec2 p = (vTexCoord - vec2(0.5)) * u_canvasPx;
  float inset = u_shapeInsetPx;
  float halfMinShape = max(halfMin - inset, 1.0);
  vec2 halfSizeShape = max(contentHalf - vec2(inset), vec2(1.0));
  float rShape = clamp(u_cornerRadiusPx - inset * 0.35, 0.0, min(halfSizeShape.x, halfSizeShape.y));
  vec2 pShape = pointerShapeSpace(p, halfMin);

  float pinch = 0.0;
  if (u_loadingBubble > 0.001) {
    float rho = length(pShape);
    vec2 u = rho > 1e-4 ? pShape.xy / rho : vec2(1.0, 0.0);
    float tm = u_ringAnimAccum;
    float fq = max(u_loadingBubbleFreq, 0.05);
    float w = sin(fq * (5.0 * u.x + 2.0 * u.y) + tm * 1.1) * 0.5
            + sin(fq * (3.0 * u.x - 6.0 * u.y) - tm * 0.85) * 0.35
            + sin(fq * (1.2 * u.x + 2.3 * u.y) + tm * 0.4) * 0.15;
    w = w * 0.5 + 0.5;
    float wterm = 0.04 + 0.08 * w;
    float pulseDepth = clamp(u_loadingBubblePulseAmp * u_loadingBubblePulseLift, 0.0, 2.5);
    float oscLow = max(0.0, 1.0 - 0.5 * min(pulseDepth, 2.0));
    float s = 0.5 + 0.5 * sin(u_bubblePulseAccum);
    float pulseMul = pulseDepth > 0.001 ? mix(oscLow, 1.0, s) : 1.0;
    const float PINCH_CAP = 0.12;
    float M = u_loadingBubble * wterm;
    pinch = min(M, PINCH_CAP) * pulseMul;
  }
  float d = sdCornerBox(pShape, halfSizeShape, rShape, u_cornerExponent) + pinch * halfMinShape;

  float aa = max(fwidth(d), 1e-4);
  float edgeAlpha = 1.0 - smoothstep(-aa, aa, d);
  if (edgeAlpha <= 0.001) {
    gl_FragColor = u_outerGlow > 0.001 ? outerBloom(pShape, d) : vec4(0.0);
    return;
  }

  float dist = max(-d, 0.0);
  float distNorm = dist / max(halfMin, 1.0);
  float fDist = max(f(distNorm), 0.0001);
  vec2 sampleP = p * pow(fDist, u_fPower);
  vec2 coord = sampleP / u_canvasPx + vec2(0.5);
  float n = (rand(gl_FragCoord.xy * 1e-3) - 0.5) * u_noise;

  vec3 color;
  if (u_dispersion > 0.001) {
    float pLen = length(p);
    vec2 radial = pLen > 1e-4 ? p / pLen : vec2(0.0);
    float rimT = 1.0 - smoothstep(0.0, DISPERSION_REACH, distNorm);
    vec2 dispUv = radial * (DISPERSION_SPREAD * u_dispersion * halfMin * rimT) / u_canvasPx;
    color = vec3(
      texture2D(u_blurTexture, blurSampleUv(coord + dispUv)).r,
      texture2D(u_blurTexture, blurSampleUv(coord)).g,
      texture2D(u_blurTexture, blurSampleUv(coord - dispUv)).b
    );
  } else {
    color = texture2D(u_blurTexture, blurSampleUv(coord)).rgb;
  }
  color += vec3(n);

  float glow = Glow();
  float edge = smoothstep(u_glowEdge0, u_glowEdge1, distNorm);
  float mul = glow * u_glowWeight * edge + 1.0 + u_glowBias;
  vec3 glowTint = mix(LENS_COOL, LENS_WARM, 0.5 + 0.5 * glow);
  color *= vec3(mul) * mix(vec3(1.0), glowTint, GLOW_TINT_MIX * edge);

  if (u_loadingRing > 0.001 && u_ringStrength > 0.0001) {
    float edgePx = max(dist, 0.0);
    float ang = atan(pShape.y, pShape.x);
    float na = u_ringNoiseAmp;
    float tm = u_ringAnimAccum;
    float nAnim = sin(4.0 * ang + tm * 1.05) * 0.5
                + sin(11.0 * ang - tm * 0.78) * 0.32
                + sin(19.0 * ang + tm * 1.4) * 0.18
                + sin(2.0 * ang - tm * 0.35) * 0.22;
    float wobble = clamp(1.0 + na * nAnim, 0.42, 1.9);
    float innerW = max(u_ringInnerPx * wobble, 0.5);
    float outerS = u_ringOuterStartPx * wobble;
    float outerE = max(u_ringOuterEndPx * wobble, outerS + 0.5);
    float atRim = exp(-edgePx / innerW);
    float deepFade = 1.0 - smoothstep(outerS, outerE, edgePx);
    float band = atRim * deepFade;
    float phase = ang + edgePx * 0.07 + u_ringAnimAccum * 0.38;
    vec3 irid = mix(vec3(1.0), lensSpectrum(phase), 0.72);
    float specular = exp(-edgePx / max(u_ringInnerPx * 0.3, 0.5));
    irid = mix(irid, vec3(1.0), 0.5 * specular);
    float ringAmp = clamp(band * u_loadingRing * u_ringStrength, 0.0, 1.0);
    color = mix(color, color * irid + irid * u_ringBoost, ringAmp);
  }

  gl_FragColor = vec4(color * edgeAlpha, edgeAlpha);
}
`;

// ---- Presets (LemonSlice values; collapsed/ambient/idleHover exponent overridden to squircle 4) ----
interface Preset {
  cornerRadiusPx: number; cornerExponent: number; fPower: number; noise: number;
  glowWeight: number; a: number; b: number; c: number; d: number;
  glowBias: number; glowEdge0: number; glowEdge1: number; blurRadiusScale: number;
  loadingRingStrength: number; loadingRingBoost: number; loadingRingInnerPx: number;
  loadingRingOuterStartPx: number; loadingRingOuterEndPx: number; loadingRingNoiseAmp: number;
  loadingRingAnimSpeed: number; loadingBubbleStrength: number; loadingBubbleFrequency: number;
  loadingBubblePulseAmplitude: number; loadingBubblePulseHz: number;
  outerGlowStrength: number; outerGlowPx: number;
}

const COLLAPSED: Preset = {
  cornerRadiusPx: 1e6, cornerExponent: 2, fPower: 0, noise: 0, glowWeight: 0,
  a: 1.2, b: 3, c: 5.2, d: 6.9, glowBias: 0, glowEdge0: 0.06, glowEdge1: 0,
  blurRadiusScale: 0, loadingRingStrength: 0, loadingRingBoost: 0, loadingRingInnerPx: 0,
  loadingRingOuterStartPx: 4, loadingRingOuterEndPx: 8, loadingRingNoiseAmp: 2.5,
  loadingRingAnimSpeed: 3, loadingBubbleStrength: 0.8, loadingBubbleFrequency: 0.6,
  loadingBubblePulseAmplitude: 0, loadingBubblePulseHz: 1, outerGlowStrength: 0, outerGlowPx: 40,
};
const AMBIENT: Preset = {
  ...COLLAPSED, cornerExponent: 4, loadingRingStrength: 0.75, loadingRingBoost: 0.35,
  loadingRingInnerPx: 18, loadingRingOuterStartPx: 18, loadingRingOuterEndPx: 96,
  loadingRingNoiseAmp: 0.5, loadingBubbleStrength: 0, outerGlowStrength: 0.14, outerGlowPx: 36,
};
const LOADING: Preset = {
  cornerRadiusPx: 1e6, cornerExponent: 2, fPower: 4.84, noise: 0, glowWeight: 0.67,
  a: 0.7, b: 2.3, c: 8, d: 2.5, glowBias: 0, glowEdge0: 0.06, glowEdge1: 0,
  blurRadiusScale: 12, loadingRingStrength: 1.1, loadingRingBoost: 0.5, loadingRingInnerPx: 28,
  loadingRingOuterStartPx: 18, loadingRingOuterEndPx: 96, loadingRingNoiseAmp: 0.5,
  loadingRingAnimSpeed: 3, loadingBubbleStrength: 0.8, loadingBubbleFrequency: 0.6,
  loadingBubblePulseAmplitude: 4, loadingBubblePulseHz: 0.8, outerGlowStrength: 0.34, outerGlowPx: 44,
};
const EXPANDED: Preset = {
  cornerRadiusPx: 72, cornerExponent: 2, fPower: 0, noise: 0, glowWeight: 0,
  a: 1, b: 0, c: 8, d: 0, glowBias: 0, glowEdge0: 0.06, glowEdge1: 0,
  blurRadiusScale: 0, loadingRingStrength: 0, loadingRingBoost: 0.5, loadingRingInnerPx: 28,
  loadingRingOuterStartPx: 18, loadingRingOuterEndPx: 96, loadingRingNoiseAmp: 0.5,
  loadingRingAnimSpeed: 3, loadingBubbleStrength: 0, loadingBubbleFrequency: 1,
  loadingBubblePulseAmplitude: 0, loadingBubblePulseHz: 1, outerGlowStrength: 0, outerGlowPx: 40,
};
const IDLE_HOVER: Preset = {
  ...COLLAPSED, cornerExponent: 4, loadingRingStrength: 1.4, loadingRingBoost: 0.85,
  loadingRingInnerPx: 4, loadingRingOuterStartPx: 18, loadingRingOuterEndPx: 220,
  loadingRingNoiseAmp: 0.5, loadingBubbleStrength: 0, outerGlowStrength: 0.3, outerGlowPx: 44,
};

function lerpPreset(a: Preset, b: Preset, t: number): Preset {
  const out = {} as Preset;
  (Object.keys(a) as (keyof Preset)[]).forEach((k) => {
    out[k] = a[k] + (b[k] - a[k]) * t;
  });
  return out;
}

const POINTER = {
  pointerSkewMax: 0.3,
  pointerShiftFrac: 0.04,
  shapeInsetCssPx: 32,
  canvasPadCssPx: 112,
  pointerSmoothing: 4,
  pointerBlendSmoothing: 8,
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function coverFit(srcW: number, srcH: number, dstW: number, dstH: number) {
  if (!(srcW > 0) || !(srcH > 0) || !(dstW > 0) || !(dstH > 0)) {
    return { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
  }
  const srcA = srcW / srcH;
  const dstA = dstW / dstH;
  if (srcA > dstA) {
    const s = dstA / srcA;
    return { scaleX: s, scaleY: 1, offsetX: (1 - s) * 0.5, offsetY: 0 };
  }
  const s = srcA / dstA;
  return { scaleX: 1, scaleY: s, offsetX: 0, offsetY: (1 - s) * 0.5 };
}

export type SquircleMode = 'idle' | 'calling' | 'live';

export interface SquircleCanvasProps {
  postersRef: React.MutableRefObject<HTMLImageElement[] | null>;
  posterIndex: number;
  morphFromIndex: number;
  morphKey: number;
  liveCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  mode: SquircleMode;
  onMorphComplete?: () => void;
  /** Fired once at init: true when the GL pipeline is live (parent then hides its DOM box/media). */
  onGlReady?: (ok: boolean) => void;
}

export default function SquircleCanvas(props: SquircleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  // Layout effect: GL is ready (and reported) before the first paint, so the
  // parent can hide its DOM fallback box without a one-frame flash.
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
        console.warn('[squircle] shader', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const program = (frag: string) => {
      const vs = compile(gl.VERTEX_SHADER, vertexShader);
      const fs = compile(gl.FRAGMENT_SHADER, frag);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      if (!p) return null;
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.warn('[squircle] link', gl.getProgramInfoLog(p));
        gl.deleteProgram(p);
        return null;
      }
      return p;
    };
    const compProg = program(compositeShader);
    const blurProg = program(blurShader);
    const glassProg = program(glassShader);
    const copyProg = program(copyShader);
    if (!compProg || !blurProg || !glassProg || !copyProg) return undefined;

    const quadPos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadPos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const quadUv = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadUv);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]), gl.STATIC_DRAW);

    const bindAttribs = (p: WebGLProgram) => {
      const pos = gl.getAttribLocation(p, 'a_position');
      if (pos >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, quadPos);
        gl.enableVertexAttribArray(pos);
        gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      }
      const uv = gl.getAttribLocation(p, 'a_texCoord');
      if (uv >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, quadUv);
        gl.enableVertexAttribArray(uv);
        gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
      }
    };
    [compProg, blurProg, glassProg, copyProg].forEach(bindAttribs);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const loc = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
    const U = {
      posterA: loc(compProg, 'uPosterA'), posterB: loc(compProg, 'uPosterB'), live: loc(compProg, 'uLive'),
      posterAScale: loc(compProg, 'uPosterAScale'), posterAOffset: loc(compProg, 'uPosterAOffset'),
      posterBScale: loc(compProg, 'uPosterBScale'), posterBOffset: loc(compProg, 'uPosterBOffset'),
      liveScale: loc(compProg, 'uLiveScale'), liveOffset: loc(compProg, 'uLiveOffset'),
      melt: loc(compProg, 'uMelt'), liveMix: loc(compProg, 'uLiveMix'), time: loc(compProg, 'uTime'),
      bg: loc(compProg, 'uBg'),
      blurImage: loc(blurProg, 'u_image'), blurTexel: loc(blurProg, 'u_texelSize'),
      blurDir: loc(blurProg, 'u_direction'), blurScale: loc(blurProg, 'u_blurRadiusScale'),
      copyImage: loc(copyProg, 'u_image'),
    };
    const G = {
      blurTex: loc(glassProg, 'u_blurTexture'), canvasPx: loc(glassProg, 'u_canvasPx'),
      cornerRadiusPx: loc(glassProg, 'u_cornerRadiusPx'), cornerExponent: loc(glassProg, 'u_cornerExponent'),
      fPower: loc(glassProg, 'u_fPower'), a: loc(glassProg, 'u_a'), b: loc(glassProg, 'u_b'),
      c: loc(glassProg, 'u_c'), d: loc(glassProg, 'u_d'), noise: loc(glassProg, 'u_noise'),
      glowWeight: loc(glassProg, 'u_glowWeight'), glowBias: loc(glassProg, 'u_glowBias'),
      glowEdge0: loc(glassProg, 'u_glowEdge0'), glowEdge1: loc(glassProg, 'u_glowEdge1'),
      loadingRing: loc(glassProg, 'u_loadingRing'), ringStrength: loc(glassProg, 'u_ringStrength'),
      ringBoost: loc(glassProg, 'u_ringBoost'), ringInnerPx: loc(glassProg, 'u_ringInnerPx'),
      ringOuterStartPx: loc(glassProg, 'u_ringOuterStartPx'), ringOuterEndPx: loc(glassProg, 'u_ringOuterEndPx'),
      ringNoiseAmp: loc(glassProg, 'u_ringNoiseAmp'), ringAnimAccum: loc(glassProg, 'u_ringAnimAccum'),
      dispersion: loc(glassProg, 'u_dispersion'), outerGlow: loc(glassProg, 'u_outerGlow'),
      outerGlowPx: loc(glassProg, 'u_outerGlowPx'), loadingBubble: loc(glassProg, 'u_loadingBubble'),
      loadingBubbleFreq: loc(glassProg, 'u_loadingBubbleFreq'),
      loadingBubblePulseAmp: loc(glassProg, 'u_loadingBubblePulseAmp'),
      loadingBubblePulseLift: loc(glassProg, 'u_loadingBubblePulseLift'),
      bubblePulseAccum: loc(glassProg, 'u_bubblePulseAccum'),
      pointerOffsetPx: loc(glassProg, 'u_pointerOffsetPx'), pointerSkew: loc(glassProg, 'u_pointerSkew'),
      pointerShift: loc(glassProg, 'u_pointerShift'), shapeInsetPx: loc(glassProg, 'u_shapeInsetPx'),
      padPx: loc(glassProg, 'u_padPx'), contentUvMin: loc(glassProg, 'u_contentUvMin'),
      contentUvSize: loc(glassProg, 'u_contentUvSize'),
    };
    gl.useProgram(compProg);
    if (U.posterA) gl.uniform1i(U.posterA, 0);
    if (U.posterB) gl.uniform1i(U.posterB, 1);
    if (U.live) gl.uniform1i(U.live, 2);
    if (U.bg) gl.uniform3fv(U.bg, hexToRgb(BG));
    gl.useProgram(blurProg);
    if (U.blurImage) gl.uniform1i(U.blurImage, 4);
    gl.useProgram(glassProg);
    if (G.blurTex) gl.uniform1i(G.blurTex, 6);
    gl.useProgram(copyProg);
    if (U.copyImage) gl.uniform1i(U.copyImage, 3);

    const makeTex = (unit: number) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    };
    const texPosterA = makeTex(0);
    const texPosterB = makeTex(1);
    const texLive = makeTex(2);
    const texGlass = makeTex(3);
    const texRt0 = makeTex(4);
    const texRt1 = makeTex(5);
    const texOut = makeTex(6);
    const fboComp = gl.createFramebuffer();
    const fboBlurA = gl.createFramebuffer();
    const fboBlurB = gl.createFramebuffer();
    const fboOut = gl.createFramebuffer();
    const fboGlass = gl.createFramebuffer();
    const allocRt = (fbo: WebGLFramebuffer | null, tex: WebGLTexture | null, w: number, h: number) => {
      if (!fbo || !tex) return;
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    };

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Sizing: content = host (stage) size; canvas padded for bloom headroom, clamped to viewport.
    let cw = 0, ch = 0, padCss = 0, padPx = 0, canvasW = 0, canvasH = 0;
    let allocW = 0, allocH = 0;
    const resize = () => {
      const r = host.getBoundingClientRect();
      cw = Math.max(1, r.width);
      ch = Math.max(1, r.height);
      padCss = Math.max(
        0,
        Math.min(
          POINTER.canvasPadCssPx,
          (window.innerWidth - cw) / 2 - 4,
          (window.innerHeight - ch) / 2 - 4,
        ),
      );
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      padPx = Math.round(padCss * dpr);
      canvasW = Math.max(1, Math.round((cw + padCss * 2) * dpr));
      canvasH = Math.max(1, Math.round((ch + padCss * 2) * dpr));
      canvas.style.width = `${cw + padCss * 2}px`;
      canvas.style.height = `${ch + padCss * 2}px`;
      if (canvasW !== allocW || canvasH !== allocH) {
        allocW = canvasW;
        allocH = canvasH;
        canvas.width = canvasW;
        canvas.height = canvasH;
        allocRt(fboComp, texRt0, canvasW, canvasH);
        allocRt(fboOut, texOut, canvasW, canvasH);
        // Blur FBOs are allocated at content size below via texRt1 reuse pattern:
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, texRt1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvasW, canvasH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBlurA);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texRt1, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBlurB);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texOut, 0);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, texGlass);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvasW, canvasH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboGlass);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texGlass, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    };
    resize();
    propsRef.current.onGlReady?.(true);
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener('resize', resize);

    // Pointer tracking (velocity-driven squash target, as in the source).
    const pointer = { x: 0, y: 0, inside: false };
    const onPointer = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.inside = true;
    };
    const onLeave = () => {
      pointer.inside = false;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);

    let visible = true;
    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    });
    io.observe(host);

    const uploadImage = (tex: WebGLTexture | null, img: HTMLImageElement | null) => {
      if (!tex || !img || !img.complete || !img.naturalWidth) return false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        return true;
      } catch {
        return false;
      }
    };

    let raf = 0;
    let lastT = performance.now();
    let loadingT = 0;
    let expandT = 0;
    let liveMix = 0;
    let ambientT = 1;
    let hoverT = 0;
    let skewT = 0;
    let circleT = 0;
    let ringAccum = 0;
    let pulseAccum = 0;
    let offX = 0;
    let offY = 0;
    let prevCX = -1;
    let prevCY = -1;
    let melt = { active: false, from: 0, to: 0, start: 0, key: -1 };
    let uploadedPosterA: HTMLImageElement | null = null;
    let uploadedPosterB: HTMLImageElement | null = null;
    let liveReady = false;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
      lastT = now;
      if (!visible || !cw) return;
      const P = propsRef.current;
      const mode = P.mode;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const contentPxW = Math.max(1, Math.round(cw * dpr));
      const contentPxH = Math.max(1, Math.round(ch * dpr));
      const halfMin = Math.min(contentPxW, contentPxH) / 2;

      // State blend factors (exponential smoothing, source rates).
      const k5 = 1 - Math.exp(-5 * dt);
      const k3 = 1 - Math.exp(-3 * dt);
      const k8 = 1 - Math.exp(-POINTER.pointerBlendSmoothing * dt);
      loadingT += ((mode === 'calling' ? 1 : 0) - loadingT) * k5;
      expandT += ((mode === 'live' ? 1 : 0) - expandT) * k3;
      const collapsedGate = Math.max(0, 1 - expandT) * (1 - loadingT);

      // Pointer: inside shape, velocity-scaled squash target.
      const hr = host.getBoundingClientRect();
      const inside =
        pointer.inside &&
        pointer.x >= hr.left && pointer.x <= hr.right &&
        pointer.y >= hr.top && pointer.y <= hr.bottom;
      let txOff = 0;
      let tyOff = 0;
      if (prevCX >= 0 && (mode === 'idle')) {
        const dx = pointer.x - prevCX;
        const dy = pointer.y - prevCY;
        const speed = dt > 0 ? Math.hypot(dx, dy) / dt : 0;
        const cxp = hr.left + hr.width / 2;
        const cyp = hr.top + hr.height / 2;
        const ox = (pointer.x - cxp) * dpr;
        const oy = -(pointer.y - cyp) * dpr;
        const mag = Math.hypot(ox, oy);
        const peak = halfMin * 0.9;
        const reach = Math.min(1, mag / Math.max(peak, 1));
        const far = Math.min(1, Math.max(0, (mag - peak) / Math.max(9 * halfMin - peak, 1)));
        const c = Math.min(1, speed / 700) * reach * (1 - far * far * (3 - 2 * far));
        const mv = Math.hypot(dx, dy);
        if (mv > 0.5 && c > 0) {
          txOff = (dx / mv) * peak * c;
          tyOff = (-dy / mv) * peak * c;
        }
        void ox; void oy;
      }
      if (prevCX >= 0) {
        prevCX = pointer.x;
        prevCY = pointer.y;
      } else {
        prevCX = pointer.x;
        prevCY = pointer.y;
      }
      const k4 = (1 - Math.exp(-POINTER.pointerSmoothing * dt)) * (reduced ? 0 : 1);
      offX += (txOff - offX) * k4;
      offY += (tyOff - offY) * k4;

      ambientT += ((mode === 'idle' ? 1 : 0) * collapsedGate - ambientT) * k8;
      hoverT += ((inside && mode === 'idle' ? 1 : 0) * collapsedGate - hoverT) * k8;
      skewT += ((inside && mode === 'idle' ? 1 : 0) * collapsedGate - skewT) * k8;

      // Preset blend: collapsed -> ambient -> hover -> loading -> expanded.
      let params = lerpPreset(COLLAPSED, AMBIENT, ambientT);
      params = lerpPreset(params, IDLE_HOVER, hoverT);
      params = lerpPreset(params, LOADING, loadingT);
      params = lerpPreset(params, EXPANDED, expandT);

      // Radius: clamp each preset to the circle radius before blending
      // (source y() helper) — lerping the raw 1e6 "circle" values would
      // keep the silhouette circular until expand lands exactly on 1.
      const circleR = Math.min(cw, ch) / 2;
      const radOf = (p: Preset) => Math.min(p.cornerRadiusPx, circleR);
      let radiusCss = radOf(COLLAPSED);
      radiusCss += (radOf(AMBIENT) - radiusCss) * ambientT;
      radiusCss += (radOf(IDLE_HOVER) - radiusCss) * hoverT;
      radiusCss += (radOf(LOADING) - radiusCss) * loadingT;
      radiusCss += (radOf(EXPANDED) - radiusCss) * expandT;
      const isCircle = radiusCss >= Math.min(cw, ch) / 2 - 1 && Math.abs(cw - ch) <= 2;
      circleT += ((isCircle ? 1 : 0) - circleT) * (1 - Math.exp(-5 * dt));

      const ringVis = Math.min(
        1,
        Math.max(ambientT, hoverT) * (1 - loadingT) * (1 - expandT) + loadingT * (1 - expandT),
      );
      if (!reduced) {
        ringAccum += dt * params.loadingRingAnimSpeed * ringVis;
        pulseAccum += dt * params.loadingBubblePulseHz * Math.PI * 2;
      }

      // Media textures.
      const posters = P.postersRef.current ?? [];
      const posterImg = (idx: number) => posters[idx] ?? null;
      const curPoster = posterImg(P.posterIndex);
      let meltP = P.posterIndex === (melt.active ? melt.to : P.posterIndex) && !melt.active ? 0 : 1;
      if (melt.key !== P.morphKey && P.morphKey !== 0) {
        melt = { active: true, from: P.morphFromIndex, to: P.posterIndex, start: now, key: P.morphKey };
      }
      let fromImg = posterImg(melt.active ? melt.from : P.posterIndex);
      let toImg = posterImg(melt.active ? melt.to : P.posterIndex);
      if (melt.active) {
        const t = Math.min(1, Math.max(0, (now - melt.start) / 1100));
        meltP = t * t * (3 - 2 * t);
        if (t >= 1) {
          melt.active = false;
          meltP = 1;
          P.onMorphComplete?.();
        }
      }
      if (!melt.active) {
        fromImg = curPoster;
        toImg = curPoster;
        meltP = 0;
      }
      // Poster textures are static: upload once per element (like the source's
      // per-media texture cache); live canvas below re-uploads every frame.
      if (fromImg && uploadedPosterA !== fromImg) {
        if (uploadImage(texPosterA, fromImg)) uploadedPosterA = fromImg;
      }
      if (toImg && uploadedPosterB !== toImg) {
        if (uploadImage(texPosterB, toImg)) uploadedPosterB = toImg;
      }

      const liveCanvas = P.liveCanvasRef.current;
      if (liveCanvas && liveCanvas.width > 0) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, texLive);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, liveCanvas);
          liveReady = true;
        } catch {
          liveReady = false;
        }
      }
      liveMix += ((mode === 'live' && liveReady ? 1 : 0) - liveMix) * k5;

      const fitA = coverFit(fromImg?.naturalWidth ?? 0, fromImg?.naturalHeight ?? 0, cw, ch);
      const fitB = coverFit(toImg?.naturalWidth ?? 0, toImg?.naturalHeight ?? 0, cw, ch);
      const fitL = coverFit(liveCanvas?.width ?? 0, liveCanvas?.height ?? 0, cw, ch);

      // Pass 1: composite into content viewport of RT0.
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboComp);
      gl.viewport(padPx, padPx, contentPxW, contentPxH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(compProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texPosterA);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texPosterB);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texLive);
      if (U.posterAScale) gl.uniform2f(U.posterAScale, fitA.scaleX, fitA.scaleY);
      if (U.posterAOffset) gl.uniform2f(U.posterAOffset, fitA.offsetX, fitA.offsetY);
      if (U.posterBScale) gl.uniform2f(U.posterBScale, fitB.scaleX, fitB.scaleY);
      if (U.posterBOffset) gl.uniform2f(U.posterBOffset, fitB.offsetX, fitB.offsetY);
      if (U.liveScale) gl.uniform2f(U.liveScale, fitL.scaleX, fitL.scaleY);
      if (U.liveOffset) gl.uniform2f(U.liveOffset, fitL.offsetX, fitL.offsetY);
      if (U.melt) gl.uniform1f(U.melt, meltP);
      if (U.liveMix) gl.uniform1f(U.liveMix, liveMix);
      if (U.time) gl.uniform1f(U.time, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Pass 2+3: blur H/V twice (full scale, then half) ping-ponging RT1 <-> Out.
      const blurPass = (srcTex: WebGLTexture | null, dstFbo: WebGLFramebuffer | null, dirX: number, dirY: number, scale: number) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo);
        gl.viewport(0, 0, canvasW, canvasH);
        gl.useProgram(blurProg);
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        if (U.blurTexel) gl.uniform2f(U.blurTexel, 1 / canvasW, 1 / canvasH);
        if (U.blurDir) gl.uniform2f(U.blurDir, dirX, dirY);
        if (U.blurScale) gl.uniform1f(U.blurScale, scale);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      // Always four blur passes (scale 0 taps coincide = identity copy):
      // pass-count parity must stay constant or the image flips vertically
      // between the flat and blurred states.
      const s = params.blurRadiusScale;
      blurPass(texRt0, fboBlurA, 1, 0, s);
      blurPass(texRt1, fboBlurB, 0, 1, s);
      blurPass(texOut, fboBlurA, 1, 0, s * 0.5);
      blurPass(texRt1, fboBlurB, 0, 1, s * 0.5);

      // Pass 4: glass composite to screen.
      const offMag = Math.hypot(offX, offY);
      const peak = halfMin * 0.9;
      const ei = peak > 0 ? Math.min(1, offMag / peak) : 0;
      const el = peak > 0 ? Math.min(1, Math.max(0, (offMag - peak) / Math.max(4.5 * halfMin - peak, 1))) : 0;
      const shapeInset = ei * (1 - el * el * (3 - 2 * el)) * Math.max(skewT * POINTER.pointerSkewMax, skewT * POINTER.pointerShiftFrac) * POINTER.shapeInsetCssPx * dpr;

      gl.bindFramebuffer(gl.FRAMEBUFFER, fboGlass);
      gl.viewport(0, 0, canvasW, canvasH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(glassProg);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, texOut);
      if (G.canvasPx) gl.uniform2f(G.canvasPx, canvasW, canvasH);
      if (G.cornerRadiusPx) gl.uniform1f(G.cornerRadiusPx, radiusCss * dpr);
      if (G.cornerExponent) gl.uniform1f(G.cornerExponent, params.cornerExponent);
      if (G.fPower) gl.uniform1f(G.fPower, params.fPower);
      if (G.a) gl.uniform1f(G.a, params.a);
      if (G.b) gl.uniform1f(G.b, params.b);
      if (G.c) gl.uniform1f(G.c, params.c);
      if (G.d) gl.uniform1f(G.d, params.d);
      if (G.noise) gl.uniform1f(G.noise, params.noise);
      if (G.glowWeight) gl.uniform1f(G.glowWeight, params.glowWeight);
      if (G.glowBias) gl.uniform1f(G.glowBias, params.glowBias);
      if (G.glowEdge0) gl.uniform1f(G.glowEdge0, params.glowEdge0);
      if (G.glowEdge1) gl.uniform1f(G.glowEdge1, params.glowEdge1);
      if (G.loadingRing) gl.uniform1f(G.loadingRing, ringVis);
      if (G.ringStrength) gl.uniform1f(G.ringStrength, params.loadingRingStrength);
      if (G.ringBoost) gl.uniform1f(G.ringBoost, params.loadingRingBoost);
      if (G.ringInnerPx) gl.uniform1f(G.ringInnerPx, params.loadingRingInnerPx * dpr);
      if (G.ringOuterStartPx) gl.uniform1f(G.ringOuterStartPx, params.loadingRingOuterStartPx * dpr);
      if (G.ringOuterEndPx) gl.uniform1f(G.ringOuterEndPx, params.loadingRingOuterEndPx * dpr);
      if (G.ringNoiseAmp) gl.uniform1f(G.ringNoiseAmp, params.loadingRingNoiseAmp);
      if (G.ringAnimAccum) gl.uniform1f(G.ringAnimAccum, ringAccum);
      if (G.dispersion) gl.uniform1f(G.dispersion, Math.max(0, 1 - expandT));
      if (G.outerGlow) gl.uniform1f(G.outerGlow, params.outerGlowStrength * Math.min(1, Math.max(ringVis, loadingT * (1 - expandT))));
      if (G.outerGlowPx) gl.uniform1f(G.outerGlowPx, params.outerGlowPx * dpr);
      if (G.loadingBubble) gl.uniform1f(G.loadingBubble, ringVis * params.loadingBubbleStrength * circleT);
      if (G.loadingBubbleFreq) gl.uniform1f(G.loadingBubbleFreq, params.loadingBubbleFrequency);
      if (G.loadingBubblePulseAmp) gl.uniform1f(G.loadingBubblePulseAmp, params.loadingBubblePulseAmplitude);
      if (G.loadingBubblePulseLift) gl.uniform1f(G.loadingBubblePulseLift, Math.min(1, Math.max(0, loadingT * (1 - expandT))));
      if (G.bubblePulseAccum) gl.uniform1f(G.bubblePulseAccum, pulseAccum);
      if (G.pointerOffsetPx) gl.uniform2f(G.pointerOffsetPx, offX, offY);
      if (G.pointerSkew) gl.uniform1f(G.pointerSkew, skewT * POINTER.pointerSkewMax);
      if (G.pointerShift) gl.uniform1f(G.pointerShift, skewT * POINTER.pointerShiftFrac);
      if (G.shapeInsetPx) gl.uniform1f(G.shapeInsetPx, shapeInset);
      if (G.padPx) gl.uniform1f(G.padPx, padPx);
      if (G.contentUvMin) gl.uniform2f(G.contentUvMin, padPx / canvasW, padPx / canvasH);
      if (G.contentUvSize) gl.uniform2f(G.contentUvSize, contentPxW / canvasW, contentPxH / canvasH);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Pass 5: copy glass output to screen (keeps flip parity odd = upright).
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvasW, canvasH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(copyProg);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, texGlass);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerleave', onLeave);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      [texPosterA, texPosterB, texLive, texGlass, texRt0, texRt1, texOut].forEach((t) => t && gl.deleteTexture(t));
      [fboComp, fboBlurA, fboBlurB, fboOut, fboGlass].forEach((f) => f && gl.deleteFramebuffer(f));
      if (quadPos) gl.deleteBuffer(quadPos);
      if (quadUv) gl.deleteBuffer(quadUv);
      [compProg, blurProg, glassProg, copyProg].forEach((p) => p && gl.deleteProgram(p));
      // No loseContext(): StrictMode remounts reuse this same canvas element,
      // and a lost context can never be recovered on it.
    };
    // Mount-only driver; all reactive inputs flow through propsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-[6] -translate-x-1/2 -translate-y-1/2"
    />
  );
}
