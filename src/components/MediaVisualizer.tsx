/**
 * MediaVisualizer (KinSys 1.4.0) — replaces the now-playing card.
 *
 * Michael's direction (2026-12-07): no card. A Trap Nation-style
 * visualizer — a circular emblem with oscillation/spectrum waves
 * radiating from it, media controls folded into the visual itself.
 * It exists ONLY while a real media session exists on the phone
 * (the stage renders nothing otherwise), and its motion comes from
 * the phone's real audio output (android.media.audiofx.Visualizer
 * via the shell bridge). When capture is unavailable (permission or
 * an app that blocks it), the ring breathes gently with playback
 * progress instead — it never invents a fake waveform dance.
 */
import { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import {
  onNativeAudioFrame,
  type NativeMediaSession,
} from '../utils/nativeBridge';

interface MediaVisualizerProps {
  session: NativeMediaSession;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
}

const SEGMENTS = 64;

export function MediaVisualizer({
  session,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
}: MediaVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const binsRef = useRef<Float32Array>(new Float32Array(SEGMENTS));
  const levelRef = useRef(0);
  const hasRealAudioRef = useRef(false);
  const playingRef = useRef(session.playing);
  playingRef.current = session.playing;

  const [positionSec, setPositionSec] = useState(session.positionSec);

  // Resync position when the shell reports a new one (track change, seek).
  useEffect(() => {
    setPositionSec(session.positionSec);
  }, [session.positionSec, session.title]);

  useEffect(() => {
    if (!session.playing) return;
    const timer = window.setInterval(() => {
      setPositionSec((prev) =>
        session.durationSec > 0 ? Math.min(prev + 1, session.durationSec) : prev + 1,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.playing, session.durationSec]);

  // Real audio frames from the shell capture.
  useEffect(
    () =>
      onNativeAudioFrame((frame) => {
        hasRealAudioRef.current = true;
        const bins = binsRef.current;
        for (let i = 0; i < SEGMENTS; i++) {
          const src = frame.bins[Math.floor((i / SEGMENTS) * frame.bins.length)] ?? 0;
          bins[i] = Math.max(src, bins[i] * 0.72);
        }
        levelRef.current = frame.level;
      }),
    [],
  );

  // Canvas render loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 96;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size / 2;
    const cy = size / 2;
    const baseR = 27;
    let raf = 0;

    const draw = (now: number) => {
      const bins = binsRef.current;
      const playing = playingRef.current;
      ctx.clearRect(0, 0, size, size);

      // Fallback motion (no real capture): a slow breathing ring tied to
      // playback, flat when paused. Real frames override this entirely.
      if (!hasRealAudioRef.current) {
        const breathe = playing ? 0.16 + 0.1 * Math.sin(now / 700) : 0.05;
        for (let i = 0; i < SEGMENTS; i++) {
          bins[i] += (breathe - bins[i]) * 0.06;
        }
        levelRef.current = playing ? 0.25 + 0.12 * Math.sin(now / 700) : 0.05;
      } else if (!playing) {
        for (let i = 0; i < SEGMENTS; i++) bins[i] *= 0.94;
        levelRef.current *= 0.94;
      }

      // Bass glow behind the emblem.
      const glow = ctx.createRadialGradient(cx, cy, baseR * 0.4, cx, cy, baseR + 26);
      glow.addColorStop(0, `rgba(217, 72, 38, ${0.26 + levelRef.current * 0.3})`);
      glow.addColorStop(1, 'rgba(217, 72, 38, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      // Radial spectrum bars (the Trap Nation ring).
      ctx.lineCap = 'round';
      for (let i = 0; i < SEGMENTS; i++) {
        const angle = (i / SEGMENTS) * Math.PI * 2 - Math.PI / 2;
        const v = bins[i];
        const inner = baseR + 3;
        const outer = inner + 2.5 + v * 15;
        ctx.strokeStyle =
          i % 8 === 0 ? 'rgba(255, 138, 92, 0.95)' : 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.stroke();
      }

      // Oscillation ring — a smooth closed waveform around the emblem.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i <= SEGMENTS; i++) {
        const idx = i % SEGMENTS;
        const angle = (i / SEGMENTS) * Math.PI * 2 - Math.PI / 2;
        const r = baseR - 4 + bins[idx] * 5;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      // Emblem disc.
      const disc = ctx.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, baseR - 6);
      disc.addColorStop(0, 'rgba(255,255,255,0.20)');
      disc.addColorStop(0.55, 'rgba(20,24,34,0.88)');
      disc.addColorStop(1, 'rgba(10,12,18,0.94)');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const progress =
    session.durationSec > 0
      ? Math.min(1, positionSec / session.durationSec)
      : 0;

  return (
    <div
      className="mt-4 flex items-center gap-3 px-2 py-1"
      data-testid="media-visualizer"
    >
      <div className="relative w-24 h-24 shrink-0">
        <canvas ref={canvasRef} style={{ width: 96, height: 96 }} aria-hidden="true" />
        {/* Progress arc */}
        <svg
          className="absolute inset-0 -rotate-90 pointer-events-none"
          width="96"
          height="96"
          viewBox="0 0 96 96"
          aria-hidden="true"
        >
          <circle cx="48" cy="48" r="45" fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />
          <circle
            cx="48"
            cy="48"
            r="45"
            fill="none"
            stroke="#D94826"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 45}`}
            strokeDashoffset={`${2 * Math.PI * 45 * (1 - progress)}`}
          />
        </svg>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          aria-label={session.playing ? 'Pause playback' : 'Resume playback'}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors"
        >
          {session.playing ? (
            <Pause size={17} aria-hidden="true" />
          ) : (
            <Play size={17} aria-hidden="true" className="ml-0.5" />
          )}
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-semibold text-white truncate">{session.title}</div>
        <div className="text-[11px] text-white/65 truncate">
          {session.artist}
          {session.album ? ` · ${session.album}` : ''}
        </div>
        <div className="mt-1 text-[10px] text-white/45 tabular-nums">
          {Math.floor(positionSec / 60)}:{String(positionSec % 60).padStart(2, '0')}
          {session.durationSec > 0
            ? ` / ${Math.floor(session.durationSec / 60)}:${String(session.durationSec % 60).padStart(2, '0')}`
            : ''}
        </div>
      </div>

      <div className="flex flex-col gap-1 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPrevTrack();
          }}
          aria-label="Previous track"
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
        >
          <SkipBack size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNextTrack();
          }}
          aria-label="Next track"
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
        >
          <SkipForward size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
