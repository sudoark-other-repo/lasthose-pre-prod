import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Mic, MicOff, PhoneOff, Video } from 'lucide-react';
import {
  createAvatarStream,
  type AvatarStreamEngine,
  type WebSocketSessionHandle,
} from 'mesh-avatar-stream-engine';
import { type AvatarPreset } from '../data/landingData';
import SquircleCanvas from './SquircleCanvas';
import BubbleThumbsCanvas from './BubbleThumbsCanvas';
import { useLandingCopy } from './landingVariant';

// Default same-origin: vite.config proxies /api + /ws to the stream server,
// so the page works via LAN IPs / HTTPS tunnels (a hard-coded localhost URL
// would point at the viewing device and trip mixed-content rules). Set
// VITE_AVATAR_STREAM_URL only for cross-origin stream deployments.
const STREAM_HTTP = (import.meta.env.VITE_AVATAR_STREAM_URL || '').replace(/\/$/, '');

type LoadedAvatarPreset = AvatarPreset & { mavatarUrl?: string };

interface MorphState {
  from: number;
  to: number;
  key: number;
}

interface HeroAvatarDemoProps {
  onOpenSample: () => void;
}

export function HeroAvatarDemo({ onOpenSample }: HeroAvatarDemoProps) {
  const [presets, setPresets] = useState<LoadedAvatarPreset[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [callState, setCallState] = useState<'idle' | 'calling' | 'live'>('idle');
  const [avatarReady, setAvatarReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [subtitle, setSubtitle] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);

  const [morph, setMorph] = useState<MorphState | null>(null);
  // True once the WebGL squircle pipeline is live: the DOM stage box/media
  // underneath are then hidden (they remain as the no-WebGL fallback).
  const [glActive, setGlActive] = useState(false);
  const handleGlReady = useCallback((ok: boolean) => setGlActive(ok), []);
  const [thumbsGl, setThumbsGl] = useState(false);
  const handleThumbsGlReady = useCallback((ok: boolean) => setThumbsGl(ok), []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AvatarStreamEngine | null>(null);
  const sessionRef = useRef<WebSocketSessionHandle | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tlThumbRef = useRef<HTMLButtonElement | null>(null);
  const brThumbRef = useRef<HTMLButtonElement | null>(null);
  const callTokenRef = useRef(0);
  const toneRef = useRef<{ ctx: AudioContext; master: GainNode; interval: number } | null>(null);
  const [suck, setSuck] = useState({ tl: { x: 0, y: 0 }, br: { x: 0, y: 0 } });
  const reduceMotion = useReducedMotion();

  const copy = useLandingCopy();
  const activeAvatar = presets.find((p) => p.id === activeId) ?? presets[0] ?? null;
  const activeAvatarId = activeAvatar?.id ?? '';
  const activeIndex = activeAvatar ? Math.max(0, presets.findIndex((p) => p.id === activeAvatar.id)) : 0;
  // Switching is only allowed between calls, and not while a switch is already running.
  const switchingLocked = callState !== 'idle' || morph !== null;
  // Poster image is the preview state; the live canvas is only shown once a
  // call starts (calling/live) and hides again when the call ends. The stream
  // engine still loads/runs in the background so revealing it is instant.
  const showLive = callState !== 'idle';
  const sideAvatars = activeAvatar ? presets.filter((p) => p.id !== activeAvatar.id) : [];
  const topLeftAvatar = sideAvatars[0];
  const bottomRightAvatar = sideAvatars[1];

  const stopTone = useCallback(() => {
    const tone = toneRef.current;
    if (!tone) return;
    window.clearInterval(tone.interval);
    tone.master.gain.setTargetAtTime(0, tone.ctx.currentTime, 0.05);
  }, []);

  // Synthesized dual-tone ring (440+480Hz bursts) — no audio asset needed.
  // The AudioContext is created/resumed inside the Start-call click gesture.
  const startTone = useCallback(() => {
    try {
      if (!toneRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        toneRef.current = { ctx, master, interval: 0 };
      }
      const { ctx, master } = toneRef.current;
      void ctx.resume();
      master.gain.setTargetAtTime(0.12, ctx.currentTime, 0.05);
      const burst = () => {
        const t = ctx.currentTime + 0.03;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + 0.03);
        g.gain.setValueAtTime(1, t + 0.75);
        g.gain.linearRampToValueAtTime(0, t + 0.9);
        g.connect(master);
        [440, 480].forEach((freq) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.connect(g);
          osc.start(t);
          osc.stop(t + 0.95);
        });
      };
      burst();
      window.clearInterval(toneRef.current.interval);
      toneRef.current.interval = window.setInterval(burst, 1600);
    } catch {
      // Ring tone is decorative; the call still connects without it.
    }
  }, []);

  useEffect(
    () => () => {
      stopTone();
      void toneRef.current?.ctx.close().catch(() => { });
    },
    [stopTone],
  );

  const endCall = useCallback(() => {
    callTokenRef.current += 1; // cancels any pending (ringing) connect
    stopTone();
    sessionRef.current?.close();
    sessionRef.current = null;
    engineRef.current?.stopAudio();
    setCallState('idle');
    setMuted(false);
    setElapsed(0);
    setVoiceLevel(0);
  }, [stopTone]);

  // Measure thumb→stage-center vectors so the suck-in animation lands exactly
  // on the center avatar at any viewport size.
  const measureSuck = useCallback(() => {
    const stage = stageRef.current?.getBoundingClientRect();
    const tl = tlThumbRef.current?.getBoundingClientRect();
    const br = brThumbRef.current?.getBoundingClientRect();
    if (!stage || !tl || !br) return;
    const cx = stage.left + stage.width / 2;
    const cy = stage.top + stage.height / 2;
    setSuck({
      tl: { x: cx - (tl.left + tl.width / 2), y: cy - (tl.top + tl.height / 2) },
      br: { x: cx - (br.left + br.width / 2), y: cy - (br.top + br.height / 2) },
    });
  }, []);

  const switchAvatar = useCallback(
    (id: string) => {
      if (switchingLocked || id === activeId) return;
      const to = presets.findIndex((p) => p.id === id);
      if (to < 0 || to === activeIndex) return;
      // Mark not-ready in the SAME render as the switch so "Start call" stays
      // disabled until the new engine is ready (it is also reset in the load effect).
      setAvatarReady(false);
      setMorph({ from: activeIndex, to, key: Date.now() });
      setActiveId(id);
    },
    [activeId, activeIndex, presets, switchingLocked],
  );

  const posterUrls = useMemo(
    () =>
      presets.map((p) =>
        p.image.startsWith('http') || p.image.startsWith('/api/')
          ? p.image
          : `${STREAM_HTTP}/api/avatars/${encodeURIComponent(p.id)}/source.png`,
      ),
    [presets],
  );

  // Fetch backend-configured featured avatars for the active landing variant ('loved' | 'divine')
  useEffect(() => {
    let mounted = true;
    fetch(`${STREAM_HTTP}/api/landing-avatars?variant=${encodeURIComponent(copy.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { avatars?: Array<{ id: string; name?: string; relation?: string; greetingLine?: string; ready?: boolean; sourcePath?: string; mavatarPath?: string }> } | null) => {
        if (!mounted || !data?.avatars?.length) return;
        const mapped: LoadedAvatarPreset[] = data.avatars
          .filter((item) => item.ready !== false && item.id)
          .slice(0, 3)
          .map((item) => {
            const sourcePath = item.sourcePath || `/avatars/${encodeURIComponent(item.id)}/source.png`;
            const mavatarPath = item.mavatarPath || `/avatars/${encodeURIComponent(item.id)}/avatar.mavatar`;
            const displayName = item.name?.trim() || item.id;
            return {
              id: item.id,
              name: displayName,
              relation: item.relation?.trim() || 'Live avatar',
              image: sourcePath.startsWith('http') ? sourcePath : `${STREAM_HTTP}${sourcePath}`,
              mavatarUrl: mavatarPath.startsWith('http') ? mavatarPath : `${STREAM_HTTP}${mavatarPath}`,
              alt: `${displayName} animated avatar portrait`,
              greetingLine: item.greetingLine?.trim() || `“Hi, I’m ${displayName}. Let’s talk.”`,
            };
          });
        if (!mapped.length) return;
        setPresets(mapped);
        setActiveId((curr) => (mapped.some((m) => m.id === curr) ? curr : mapped[0].id));
      })
      .catch(() => {
        /* keep empty state when stream-server is offline */
      });
    return () => {
      mounted = false;
    };
  }, [copy.id]);

  // Preload poster images (kept as elements) so the squircle renderer can
  // upload their textures synchronously on switch — no async gap before the melt.
  const preloadedRef = useRef<HTMLImageElement[] | null>(null);
  useEffect(() => {
    preloadedRef.current = posterUrls.map((url) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = url;
      return img;
    });
  }, [posterUrls]);

  // SquircleCanvas reports melt completion; the 8s timer is only a safety net.
  const handleMorphComplete = useCallback(() => setMorph(null), []);
  useEffect(() => {
    if (!morph) return undefined;
    if (callError) {
      setMorph(null);
      return undefined;
    }
    const timer = window.setTimeout(() => setMorph(null), 8000);
    return () => window.clearTimeout(timer);
  }, [morph, callError]);

  // Load live .mavatar stream engine whenever active avatar changes
  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;
    if (!canvas || !activeAvatarId) return;

    setAvatarReady(false);
    setCallError(null);
    setSubtitle(null);
    endCall();

    const activeMavatarUrl =
      activeAvatar?.mavatarUrl ||
      `${STREAM_HTTP}/avatars/${encodeURIComponent(activeAvatarId)}/avatar.mavatar`;

    createAvatarStream({
      canvas,
      src: activeMavatarUrl,
      fps: 30,
      sampleRate: 16000,
      autoIdle: true,
      autoMotion: false,
      talkGain: 0.6,
      onVoiceLevel: (lvl) => {
        if (mounted) setVoiceLevel(lvl);
      },
    })
      .then((engine) => {
        if (!mounted) {
          engine.destroy();
          return;
        }
        engineRef.current = engine;
        setAvatarReady(true);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        const msg = err instanceof Error ? err.message : 'Failed to load avatar stream';
        setCallError(msg);
      });

    return () => {
      mounted = false;
      sessionRef.current?.close();
      sessionRef.current = null;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [activeAvatarId, endCall]);

  // 60-second sample call timer while live
  useEffect(() => {
    if (callState !== 'live') {
      setElapsed(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev >= 60) {
          endCall();
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callState, endCall]);

  const startCall = async () => {
    if (!engineRef.current || callState !== 'idle' || morph) return;
    setCallError(null);
    setSubtitle(null);
    measureSuck();
    const token = ++callTokenRef.current;
    setCallState('calling');
    startTone();

    // Ring for a random 2–4s before actually connecting.
    await new Promise((resolve) => window.setTimeout(resolve, 2000 + Math.random() * 2000));
    if (callTokenRef.current !== token) return; // cancelled while ringing

    try {
      const signedRes = await fetch(`${STREAM_HTTP}/api/elevenlabs/signed-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarId: activeAvatarId, language: 'en' }),
      });
      const signedData = (await signedRes.json()) as { signedUrl?: string; error?: string };
      if (!signedRes.ok || !signedData.signedUrl) {
        throw new Error(signedData.error || 'Failed to get ElevenLabs signed URL');
      }
      if (callTokenRef.current !== token) return;

      const session = await engineRef.current.connectWebSocket({
        wsUrl: signedData.signedUrl,
        mic: true,
        onStatusChange: (next) => {
          if (callTokenRef.current !== token) return;
          if (next === 'live') {
            stopTone();
            setCallState('live');
          } else if (next === 'closed' || next === 'error') {
            stopTone();
            setCallState('idle');
            setMuted(false);
          }
        },
        onTranscript: ({ role, text }) => {
          if (role === 'avatar') setSubtitle(text);
        },
        onError: (msg) => {
          if (callTokenRef.current !== token) return;
          stopTone();
          setCallError(msg);
          setCallState('idle');
        },
      });
      if (callTokenRef.current !== token) {
        session.close();
        return;
      }
      sessionRef.current = session;
    } catch (err: unknown) {
      if (callTokenRef.current !== token) return;
      stopTone();
      const msg = err instanceof Error ? err.message : 'Could not start live call';
      setCallError(msg);
      setCallState('idle');
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      sessionRef.current?.setMuted(next);
      return next;
    });
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <section className="relative overflow-hidden px-6 pb-20 pt-10 sm:pt-14 md:pb-28">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[340px] h-[520px] w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(169,195,187,0.12)_0%,transparent_70%)]"
      />

      <div className="relative mx-auto max-w-[1120px] text-center">
        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-[15ch] text-balance text-[2.75rem] font-medium text-[var(--ink-primary)] sm:text-[4rem] md:text-[4.5rem]"
        >
          {copy.heroHeadline}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto mt-5 max-w-[44ch] text-pretty text-base text-[var(--ink-muted)] sm:text-lg"
        >
          {copy.heroSub}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="mt-7 flex flex-wrap items-center justify-center gap-3"
        >
          <button
            type="button"
            onClick={onOpenSample}
            className="cursor-pointer rounded-full bg-[var(--btn-primary-bg)] px-6 py-3 text-sm font-semibold text-[var(--btn-primary-fg)] transition-all duration-150 hover:-translate-y-px hover:bg-[var(--btn-primary-hover)] active:translate-y-0"
          >
            {copy.heroCta}
          </button>
          <a
            href="#how-it-works"
            className="rounded-full border border-[var(--line-strong)] bg-[var(--bg-elevated)] px-6 py-3 text-sm font-medium text-[var(--ink-primary)] transition-all duration-150 hover:-translate-y-px"
          >
            How it works
          </a>
        </motion.div>

        {/* Recreated LemonSlice Hero Avatar Stage */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative mx-auto mt-14 w-fit sm:mt-16"
        >
          {/* Central Squircle Stage */}
          <div
            ref={stageRef}
            className={
              glActive
                ? 'relative h-[340px] w-[310px] sm:h-[420px] sm:w-[400px]'
                : 'squircle-stage stage-ambient-glow relative h-[340px] w-[310px] overflow-hidden border border-[var(--line-strong)] bg-[#142629] sm:h-[420px] sm:w-[400px]'
            }
          >
            <div className="relative h-full w-full">
              <canvas
                ref={canvasRef}
                width={720}
                height={720}
                aria-label={activeAvatar?.alt || 'Animated avatar'}
                aria-hidden={!showLive}
                className={`h-full w-full object-cover object-center transition-opacity duration-300 ${!glActive && showLive ? 'opacity-100' : 'opacity-0'
                  }`}
              />
              {activeAvatar && (
                <img
                  src={`${STREAM_HTTP}/api/avatars/${encodeURIComponent(activeAvatar.id)}/source.png`}
                  alt={activeAvatar.alt}
                  aria-hidden={showLive}
                  className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ${!glActive && !showLive ? 'opacity-100' : 'opacity-0'
                    }`}
                />
              )}
            </div>
          </div>

          <SquircleCanvas
            postersRef={preloadedRef}
            posterIndex={activeIndex}
            morphFromIndex={morph?.from ?? activeIndex}
            morphKey={morph?.key ?? 0}
            liveCanvasRef={canvasRef}
            mode={callState}
            onMorphComplete={handleMorphComplete}
            onGlReady={handleGlReady}
          />

          <BubbleThumbsCanvas
            postersRef={preloadedRef}
            onGlReady={handleThumbsGlReady}
            thumbs={[
              ...(topLeftAvatar
                ? [{ el: tlThumbRef, posterIndex: presets.findIndex((p) => p.id === topLeftAvatar.id) }]
                : []),
              ...(bottomRightAvatar
                ? [{ el: brThumbRef, posterIndex: presets.findIndex((p) => p.id === bottomRightAvatar.id) }]
                : []),
            ]}
          />

          {/* Bottom gradient only for the no-WebGL fallback: when the squircle
              canvas is live, this rectangle's sharp bottom/side edges would
              show beyond the superellipse silhouette. */}
          {!glActive && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-[7] h-36 rounded-[56px] bg-gradient-to-t from-[#0a1416]/85 via-[#0a1416]/30 to-transparent sm:rounded-[72px]"
            />
          )}

          {/* Call island: status + mic + end/cancel in one pill; subtitle sits above it */}
          <AnimatePresence>
            {callState !== 'idle' && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.25 }}
                className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2.5 px-4"
              >
                <AnimatePresence>
                  {callState === 'live' && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="flex flex-col items-center gap-2.5"
                    >
                      <div aria-label="Live voice waveform" className="flex h-6 items-center gap-1">
                        {[0.4, 0.85, 0.6, 1, 0.7, 0.9, 0.45].map((peak, idx) => (
                          <span
                            key={idx}
                            style={{
                              transform: `scaleY(${Math.max(0.25, Math.min(1, 0.25 + voiceLevel * peak * 1.15))})`,
                            }}
                            className="h-5 w-1 origin-center rounded-full bg-[#22c55e] transition-transform duration-75"
                          />
                        ))}
                      </div>
                      <p className="rounded-xl bg-[#0f1c1e]/80 px-3 py-1.5 text-xs text-[#f3f5f4] backdrop-blur-sm">
                        {subtitle || copy.greetings[activeIndex] || activeAvatar?.greetingLine || ''}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex items-center gap-2 rounded-full border border-[rgba(169,195,187,0.22)] bg-[#0f1c1e]/85 py-1.5 pl-4 pr-1.5 shadow-lg backdrop-blur-md">
                  <span
                    className={`h-2 w-2 shrink-0 animate-pulse rounded-full ${callState === 'calling' ? 'bg-amber-400' : 'bg-[#22c55e]'
                      }`}
                  />
                  <span className="whitespace-nowrap text-xs font-medium text-[#f3f5f4]">
                    {callState === 'calling' ? (
                      <>
                        Calling
                        <span aria-hidden="true">
                          {[0, 1, 2].map((i) => (
                            <motion.span
                              key={i}
                              animate={reduceMotion ? undefined : { opacity: [0.15, 1, 0.15] }}
                              transition={
                                reduceMotion
                                  ? undefined
                                  : { duration: 1.2, repeat: Infinity, delay: i * 0.25 }
                              }
                            >
                              .
                            </motion.span>
                          ))}
                        </span>
                      </>
                    ) : (
                      'English Live'
                    )}
                  </span>
                  <span className="tabular-nums whitespace-nowrap text-xs text-[#a9c3bb]">
                    {callState === 'calling' ? `` : `${formatTime(elapsed)} / 01:00`}
                  </span>
                  {callState === 'live' && (
                    <>
                      <span aria-hidden="true" className="mx-1 h-4 w-px bg-[rgba(169,195,187,0.25)]" />
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#f3f5f4] transition-colors hover:bg-[#182e32]"
                      >
                        {muted ? (
                          <MicOff className="h-4 w-4 text-[#b98b3d]" />
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={endCall}
                    aria-label={callState === 'calling' ? 'Cancel call' : 'End call'}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#dc2626] text-white transition-colors hover:bg-[#b91c1c]"
                  >
                    <PhoneOff className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {callError && (
            <div className="absolute inset-x-4 bottom-24 z-20 rounded-xl border border-red-500/40 bg-red-950/85 px-3 py-2 text-xs text-red-200 backdrop-blur-sm">
              {callError}
            </div>
          )}

          {/* Idle start button (unchanged placement) */}
          {callState === 'idle' && (
            <div className="absolute inset-x-0 bottom-5 z-20 flex items-center justify-center">
              <button
                type="button"
                onClick={startCall}
                disabled={!avatarReady || morph !== null}
                className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-call)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-all duration-150 hover:-translate-y-px hover:bg-[var(--accent-call-hover)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Video className="h-4 w-4" aria-hidden="true" />
                <span>
                  {!avatarReady ? 'Loading avatar…' : morph ? 'Switching…' : 'Start call'}
                </span>
              </button>
            </div>
          )}

          {/* Top-left Floating Squircle Avatar Switcher */}
          {topLeftAvatar && (
            <>
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{ opacity: showLive ? 0 : 1, y: showLive ? 6 : 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute -left-5 top-0 z-40 flex w-[88px] justify-center sm:-left-16 sm:top-1 sm:w-[116px]"
              >
                <span className="relative whitespace-nowrap rounded-full border border-[var(--line-strong)] bg-[#0f1c1e]/90 px-2.5 py-0.5 text-[10px] font-medium text-[#f3f5f4] shadow-md backdrop-blur-md">
                  Tap to switch
                  <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-[var(--line-strong)] bg-[#0f1c1e]/90" />
                </span>
              </motion.div>
              <motion.button
              ref={tlThumbRef}
              type="button"
              onClick={() => switchAvatar(topLeftAvatar.id)}
              disabled={switchingLocked}
              aria-label={`Switch preview to ${topLeftAvatar.name}`}
              title={callState !== 'idle' ? 'End the call to switch avatar' : undefined}
              initial={false}
              animate={
                showLive
                  ? { x: suck.tl.x, y: suck.tl.y, scale: 0.08, opacity: 0 }
                  : { x: 0, y: 0, scale: 1, opacity: 1 }
              }
              transition={
                reduceMotion
                  ? { duration: 0.01 }
                  : showLive
                    ? { duration: 0.9, ease: [0.55, 0, 0.85, 0.36] }
                    : { duration: 0.9, ease: [0.42, 0, 0.58, 1] }
              }
              whileHover={showLive || morph ? undefined : { scale: 1.04 }}
              style={showLive ? { pointerEvents: 'none' } : undefined}
              className={`squircle-thumb group absolute -left-5 top-8 z-30 h-[88px] w-[88px] cursor-pointer overflow-hidden disabled:cursor-not-allowed sm:-left-16 sm:top-10 sm:h-[116px] sm:w-[116px] ${thumbsGl
                ? 'border-transparent bg-transparent shadow-none'
                : 'border border-[var(--line-strong)] bg-[#142629] shadow-2xl'
                }`}
            >
              <img
                src={`${STREAM_HTTP}/api/avatars/${encodeURIComponent(topLeftAvatar.id)}/source.png`}
                alt={topLeftAvatar.alt}
                className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${thumbsGl ? 'opacity-0' : ''
                  }`}
              />
            </motion.button>
            </>
          )}

          {/* Bottom-right Floating Squircle Avatar Switcher */}
          {bottomRightAvatar && (
            <>
              <motion.button
              ref={brThumbRef}
              type="button"
              onClick={() => switchAvatar(bottomRightAvatar.id)}
              disabled={switchingLocked}
              aria-label={`Switch preview to ${bottomRightAvatar.name}`}
              title={callState !== 'idle' ? 'End the call to switch avatar' : undefined}
              initial={false}
              animate={
                showLive
                  ? { x: suck.br.x, y: suck.br.y, scale: 0.08, opacity: 0 }
                  : { x: 0, y: 0, scale: 1, opacity: 1 }
              }
              transition={
                reduceMotion
                  ? { duration: 0.01 }
                  : showLive
                    ? { duration: 0.9, ease: [0.55, 0, 0.85, 0.36] }
                    : { duration: 0.9, ease: [0.42, 0, 0.58, 1] }
              }
              whileHover={showLive || morph ? undefined : { scale: 1.04 }}
              style={showLive ? { pointerEvents: 'none' } : undefined}
              className={`squircle-thumb group absolute -bottom-4 -right-5 z-30 h-[88px] w-[88px] cursor-pointer overflow-hidden disabled:cursor-not-allowed sm:-bottom-5 sm:-right-16 sm:h-[116px] sm:w-[116px] ${thumbsGl
                ? 'border-transparent bg-transparent shadow-none'
                : 'border border-[var(--line-strong)] bg-[#142629] shadow-2xl'
                }`}
            >
              <img
                src={`${STREAM_HTTP}/api/avatars/${encodeURIComponent(bottomRightAvatar.id)}/source.png`}
                alt={bottomRightAvatar.alt}
                className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${thumbsGl ? 'opacity-0' : ''
                  }`}
              />
            </motion.button>
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{ opacity: showLive ? 0 : 1, y: showLive ? -6 : 0 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute -bottom-11 -right-5 z-40 flex w-[88px] justify-center sm:-bottom-12 sm:-right-16 sm:w-[116px]"
              >
                <span className="relative whitespace-nowrap rounded-full border border-[var(--line-strong)] bg-[#0f1c1e]/90 px-2.5 py-0.5 text-[10px] font-medium text-[#f3f5f4] shadow-md backdrop-blur-md">
                  <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-l border-t border-[var(--line-strong)] bg-[#0f1c1e]/90" />
                  Tap to switch
                </span>
              </motion.div>
            </>
          )}
        </motion.div>

        {/* Subtle interactive caption + Honest AI Companion Notice */}
        { /*<p className="mt-6 text-xs text-[var(--ink-dim)]">
          Previewing <span className="font-medium text-[var(--ink-primary)]">{activeAvatar?.name}</span> ({activeAvatar?.relation}) ·{' '}
          {callState !== 'idle'
            ? 'End the call to switch avatar'
            : copy.captionSwitch}
        </p> */}

        <p className="mx-auto mt-10 max-w-[48ch] rounded-xl border border-[rgba(185,139,61,0.35)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs text-[var(--ink-muted)] sm:text-sm">
          This is an AI companion, not the real person. It offers comfort and
          remembrance, not treatment.
        </p>
      </div>
    </section>
  );
}
