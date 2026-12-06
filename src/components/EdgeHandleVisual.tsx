import type { AnchorEdge, HandleShape } from '../types/launcher';
import { computeEdgeHandleDimensions } from '../utils/edgeHandleGeometry';

interface EdgeHandleVisualProps {
  shape: HandleShape;
  edge: AnchorEdge;
  lengthPx: number;
  thicknessPx: number;
  opacity: number;
  accentColor?: string;
}

/**
 * Renders the 8 authentic Sensu edge handle shapes (Pill, Thread, Glow, Beads, Drop, Moon, Tab, Aurora)
 * anchored flush to either the left or right screen edge with smooth scaling all the way down to 1dp.
 */
export function EdgeHandleVisual({
  shape,
  edge,
  lengthPx,
  thicknessPx,
  opacity,
  accentColor = '#FFFFFF',
}: EdgeHandleVisualProps) {
  const isRight = edge === 'right';
  const dims = computeEdgeHandleDimensions(shape, thicknessPx);
  const edgePosStyle = isRight ? { right: dims.insetPx } : { left: dims.insetPx };
  const dataAttrs = {
    'data-handle-shape': shape,
    'data-handle-width': String(dims.widthPx),
  };

  switch (shape) {
    case 'prism': {
      const w = dims.widthPx;
      const r = dims.borderRadiusPx;
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 flex items-center justify-center transition-all overflow-hidden"
          style={{
            ...edgePosStyle,
            width: w,
            height: lengthPx,
            opacity,
            borderRadius: isRight ? `${r}px 0 0 ${r}px` : `0 ${r}px ${r}px 0`,
            background: isRight
              ? 'linear-gradient(180deg, rgba(147,197,253,0.92) 0%, rgba(255,255,255,0.98) 48%, rgba(196,181,253,0.92) 100%)'
              : 'linear-gradient(180deg, rgba(196,181,253,0.92) 0%, rgba(255,255,255,0.98) 48%, rgba(147,197,253,0.92) 100%)',
            boxShadow: isRight
              ? `-1px 0 10px rgba(125,211,252,0.55), inset 1px 0 0 rgba(255,255,255,0.95)`
              : `1px 0 10px rgba(125,211,252,0.55), inset -1px 0 0 rgba(255,255,255,0.95)`,
          }}
        >
          {dims.showGrip && (
            <span
              className="rounded-full"
              style={{
                width: 1,
                height: Math.max(18, lengthPx * 0.45),
                background:
                  'linear-gradient(180deg, transparent 0%, rgba(15,23,42,0.45) 50%, transparent 100%)',
              }}
            />
          )}
        </span>
      );
    }

    case 'vernier': {
      const w = dims.widthPx;
      const ticks = 9;
      return (
        <svg
          aria-hidden="true"
          {...dataAttrs}
          width={w}
          height={lengthPx}
          viewBox={`0 0 ${w} ${lengthPx}`}
          className="absolute top-1/2 -translate-y-1/2"
          style={{ ...edgePosStyle, opacity }}
        >
          {/* Precision bezel hairline spine */}
          <line
            x1={isRight ? w - 0.6 : 0.6}
            y1={2}
            x2={isRight ? w - 0.6 : 0.6}
            y2={lengthPx - 2}
            stroke={accentColor}
            strokeOpacity={0.5}
            strokeWidth={1}
          />
          {Array.from({ length: ticks }).map((_, i) => {
            const frac = ticks > 1 ? i / (ticks - 1) : 0.5;
            const y = 3 + frac * (lengthPx - 6);
            const distFromCenter = Math.abs(frac - 0.5) * 2; // 0 at center, 1 at ends
            const isCenter = i === Math.floor(ticks / 2);
            const tickLen = isCenter
              ? w
              : Math.max(1.2, w * (0.72 - distFromCenter * 0.34));
            const xStart = isRight ? w : 0;
            const xEnd = isRight ? Math.max(0, w - tickLen) : Math.min(w, tickLen);
            return (
              <line
                key={i}
                x1={xStart}
                y1={y}
                x2={xEnd}
                y2={y}
                stroke={isCenter ? '#7DD3FC' : accentColor}
                strokeOpacity={isCenter ? 1 : 0.78}
                strokeWidth={isCenter ? dims.strokeWidthPx + 0.35 : dims.strokeWidthPx}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      );
    }

    case 'meniscus': {
      const w = dims.widthPx;
      const h = lengthPx;
      const d = isRight
        ? `M ${w} 0 C ${w} ${h * 0.22}, 0.6 ${h * 0.32}, 0.6 ${h * 0.5} C 0.6 ${h * 0.68}, ${w} ${h * 0.78}, ${w} ${h} Z`
        : `M 0 0 C 0 ${h * 0.22}, ${w - 0.6} ${h * 0.32}, ${w - 0.6} ${h * 0.5} C ${w - 0.6} ${h * 0.68}, 0 ${h * 0.78}, 0 ${h} Z`;
      const rim = isRight
        ? `M ${w - 0.4} ${h * 0.14} C ${w * 0.45} ${h * 0.28}, 1.2 ${h * 0.38}, 1.2 ${h * 0.5} C 1.2 ${h * 0.62}, ${w * 0.45} ${h * 0.72}, ${w - 0.4} ${h * 0.86}`
        : `M 0.4 ${h * 0.14} C ${w * 0.55} ${h * 0.28}, ${w - 1.2} ${h * 0.38}, ${w - 1.2} ${h * 0.5} C ${w - 1.2} ${h * 0.62}, ${w * 0.55} ${h * 0.72}, 0.4 ${h * 0.86}`;
      return (
        <svg
          aria-hidden="true"
          {...dataAttrs}
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="absolute top-1/2 -translate-y-1/2"
          style={{ ...edgePosStyle, opacity }}
        >
          <path d={d} fill={accentColor} fillOpacity={0.38} />
          <path
            d={rim}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity={0.92}
            strokeWidth={Math.min(1.6, dims.strokeWidthPx)}
            strokeLinecap="round"
          />
        </svg>
      );
    }

    case 'pulse': {
      const w = dims.widthPx;
      const h = lengthPx;
      const cx = w / 2;
      const d = `M ${cx} 0 Q ${w} ${h * 0.5} ${cx} ${h} Q 0 ${h * 0.5} ${cx} 0 Z`;
      const gradId = `pulse-grad-${edge}`;
      return (
        <svg
          aria-hidden="true"
          {...dataAttrs}
          width={Math.max(2, w + 1)}
          height={h}
          viewBox={`0 0 ${Math.max(2, w + 1)} ${h}`}
          className="absolute top-1/2 -translate-y-1/2"
          style={{
            ...edgePosStyle,
            opacity,
            filter: `drop-shadow(0 0 ${Math.max(2, dims.blurPx * 3)}px rgba(56,189,248,0.65))`,
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#818CF8" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path d={d} fill={`url(#${gradId})`} />
        </svg>
      );
    }

    case 'thread':
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 rounded-full transition-all"
          style={{
            ...edgePosStyle,
            width: dims.widthPx,
            height: lengthPx,
            backgroundColor: accentColor,
            opacity,
          }}
        />
      );

    case 'glow':
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 pointer-events-none transition-all"
          style={{
            ...edgePosStyle,
            width: dims.widthPx,
            height: lengthPx,
            opacity,
            background: isRight
              ? `radial-gradient(ellipse at right center, ${accentColor} 0%, transparent 72%)`
              : `radial-gradient(ellipse at left center, ${accentColor} 0%, transparent 72%)`,
          }}
        />
      );

    case 'beads': {
      const beadCount = 5;
      const beadSize = dims.widthPx;
      const centerBonus = beadSize >= 4 ? 1 : 0.4;
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center justify-between transition-all"
          style={{ ...edgePosStyle, height: lengthPx, opacity }}
        >
          {Array.from({ length: beadCount }).map((_, idx) => (
            <span
              key={idx}
              className="rounded-full"
              style={{
                width: idx === 2 ? beadSize + centerBonus : beadSize,
                height: idx === 2 ? beadSize + centerBonus : beadSize,
                backgroundColor: accentColor,
              }}
            />
          ))}
        </span>
      );
    }

    case 'drop': {
      const w = dims.widthPx;
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 transition-all"
          style={{
            ...edgePosStyle,
            width: w,
            height: lengthPx,
            opacity,
            backgroundColor: accentColor,
            borderRadius: isRight ? `${w}px 0 0 ${w}px` : `0 ${w}px ${w}px 0`,
          }}
        />
      );
    }

    case 'moon': {
      const w = dims.widthPx;
      const pad = Math.max(0.8, dims.strokeWidthPx * 0.5);
      return (
        <svg
          aria-hidden="true"
          {...dataAttrs}
          width={w}
          height={lengthPx}
          viewBox={`0 0 ${w} ${lengthPx}`}
          className="absolute top-1/2 -translate-y-1/2"
          style={{ ...edgePosStyle, opacity }}
        >
          <path
            d={
              isRight
                ? `M ${w} 2 C ${pad} ${lengthPx * 0.25}, ${pad} ${lengthPx * 0.75}, ${w} ${lengthPx - 2}`
                : `M 0 2 C ${w - pad} ${lengthPx * 0.25}, ${w - pad} ${lengthPx * 0.75}, 0 ${lengthPx - 2}`
            }
            fill="none"
            stroke={accentColor}
            strokeWidth={dims.strokeWidthPx}
            strokeLinecap="round"
          />
        </svg>
      );
    }

    case 'tab': {
      const w = dims.widthPx;
      const r = dims.borderRadiusPx;
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 flex items-center justify-center transition-all"
          style={{
            ...edgePosStyle,
            width: w,
            height: lengthPx,
            opacity,
            backgroundColor: accentColor,
            borderRadius: isRight ? `${r}px 0 0 ${r}px` : `0 ${r}px ${r}px 0`,
            boxShadow: w >= 4 ? '0 2px 10px rgba(0,0,0,0.35)' : '0 1px 4px rgba(0,0,0,0.3)',
          }}
        >
          {dims.showGrip && (
            <span
              className="rounded-full bg-black/35"
              style={{ width: dims.gripWidthPx, height: Math.max(14, lengthPx * 0.36) }}
            />
          )}
        </span>
      );
    }

    case 'aurora':
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 transition-all"
          style={{
            ...edgePosStyle,
            width: dims.widthPx,
            height: lengthPx,
            opacity,
            borderRadius: isRight ? '999px 0 0 999px' : '0 999px 999px 0',
            background:
              'linear-gradient(180deg, rgba(168,85,247,0.85) 0%, rgba(236,72,153,0.95) 50%, rgba(56,189,248,0.85) 100%)',
            filter: `blur(${dims.blurPx}px)`,
          }}
        />
      );

    case 'pill':
    default:
      return (
        <span
          aria-hidden="true"
          {...dataAttrs}
          className="absolute top-1/2 -translate-y-1/2 rounded-full transition-all shadow-[0_0_12px_rgba(0,0,0,0.45)]"
          style={{
            ...edgePosStyle,
            width: dims.widthPx,
            height: lengthPx,
            backgroundColor: accentColor,
            opacity,
          }}
        />
      );
  }
}
