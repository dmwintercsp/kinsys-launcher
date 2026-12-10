/**
 * WeatherLayer (KinSys 1.4.0, first pass) — the real local weather made
 * visible as a living layer over the home wallpaper: rain falls, snow
 * drifts, clouds move, clear nights twinkle. Driven entirely by the
 * actual current condition from utils/weather; renders nothing when
 * there is no weather to show.
 *
 * Michael's spec: the user can enable/disable it and modify its look
 * (Look settings → Weather): style 'contained' keeps the motion in the
 * header zone, 'ambient' lets it fill the screen; intensity scales the
 * particle count and presence.
 */
import { useEffect, useRef } from 'react';
import type { WeatherNow } from '../utils/weather';

interface WeatherLayerProps {
  weather: WeatherNow;
  style: 'ambient' | 'contained';
  intensity: number; // 0..1
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

export function WeatherLayer({ weather, style, intensity }: WeatherLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const styleRef = useRef(style);
  styleRef.current = style;
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let stars: Particle[] = [];
    let flashUntil = 0;
    let nextFlashAt = performance.now() + 3000 + Math.random() * 5000;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    const zoneH = () => (styleRef.current === 'contained' ? height * 0.46 : height);

    const seed = () => {
      const inten = intensityRef.current;
      const cond = weatherRef.current.condition;
      const count =
        cond === 'rain' || cond === 'storm'
          ? Math.round(30 + 80 * inten)
          : cond === 'snow'
            ? Math.round(24 + 60 * inten)
            : cond === 'cloudy' || cond === 'fog'
              ? 7
              : Math.round(14 + 26 * inten);
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * zoneH(),
        vx: (Math.random() - 0.5) * 0.3,
        vy: 0.4 + Math.random() * 0.8,
        size: 0.8 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      }));
      stars = Array.from({ length: Math.round(30 + 50 * inten) }, () => ({
        x: Math.random() * width,
        y: Math.random() * zoneH() * 0.8,
        vx: 0,
        vy: 0,
        size: 0.5 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (now: number) => {
      const w = weatherRef.current;
      const inten = intensityRef.current;
      ctx.clearRect(0, 0, width, height);
      const zh = zoneH();

      if (w.condition === 'clear' && w.isDay) {
        // Warm sun glow breathing slowly in the upper corner.
        const pulse = 0.75 + 0.25 * Math.sin(now / 2600);
        const grad = ctx.createRadialGradient(
          width * 0.82,
          height * 0.06,
          0,
          width * 0.82,
          height * 0.06,
          height * 0.42 * pulse,
        );
        grad.addColorStop(0, `rgba(255, 196, 86, ${0.20 * inten})`);
        grad.addColorStop(1, 'rgba(255, 196, 86, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, zh);
      }

      if (w.condition === 'clear' && !w.isDay) {
        ctx.fillStyle = '#FFFFFF';
        for (const s of stars) {
          const tw = 0.25 + 0.55 * Math.abs(Math.sin(now / 1400 + s.phase));
          ctx.globalAlpha = tw * inten;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (w.condition === 'cloudy' || w.condition === 'partly' || w.condition === 'fog') {
        // Slow soft blobs — clouds by day, mist by fog.
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx * (w.condition === 'fog' ? 0.5 : 0.9);
          if (p.x - 90 > width) p.x = -90;
          if (p.x + 90 < 0) p.x = width + 90;
          const r = w.condition === 'fog' ? 120 : 64 + p.size * 22;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          const alpha = (w.condition === 'fog' ? 0.10 : 0.13) * inten;
          grad.addColorStop(0, `rgba(226, 232, 240, ${alpha})`);
          grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        }
      }

      if (w.condition === 'rain' || w.condition === 'storm' || w.condition === 'snow') {
        const isSnow = w.condition === 'snow';
        ctx.strokeStyle = isSnow ? '#FFFFFF' : 'rgba(191, 219, 254, 0.75)';
        ctx.fillStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        for (const p of particles) {
          if (isSnow) {
            p.y += p.vy * 0.55;
            p.x += Math.sin(now / 900 + p.phase) * 0.45 + p.vx;
            if (p.y > zh) {
              p.y = -4;
              p.x = Math.random() * width;
            }
            ctx.globalAlpha = 0.35 + 0.45 * inten;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            p.y += p.vy * 9;
            p.x += p.vx * 2.2;
            if (p.y > zh) {
              p.y = -14;
              p.x = Math.random() * width;
            }
            ctx.globalAlpha = 0.16 + 0.4 * inten;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 2.5, p.y + 13);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        if (w.condition === 'storm') {
          if (now > nextFlashAt) {
            flashUntil = now + 130;
            nextFlashAt = now + 3500 + Math.random() * 6000;
          }
          if (now < flashUntil) {
            ctx.fillStyle = `rgba(224, 231, 255, ${0.16 * inten})`;
            ctx.fillRect(0, 0, width, height);
          }
        }
      }

      if (w.condition === 'partly' || (w.condition === 'clear' && w.isDay)) {
        // Drifting motes of light.
        ctx.fillStyle = '#FDE68A';
        for (const p of particles) {
          p.y -= p.vy * 0.16;
          p.x += Math.sin(now / 1600 + p.phase) * 0.22;
          if (p.y < -4) {
            p.y = zh + 4;
            p.x = Math.random() * width;
          }
          ctx.globalAlpha = 0.10 + 0.22 * inten * Math.abs(Math.sin(now / 1200 + p.phase));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="weather-layer"
      className="absolute inset-0 z-[4] pointer-events-none w-full h-full"
    />
  );
}
