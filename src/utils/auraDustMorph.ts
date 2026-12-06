export interface ContextDustParticleSpec {
  slotIndex: number;
  angle: number;
  phi: number;
  radius: number;
  size: number;
  phase: number;
  speed: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface DustMorphVisualState {
  x: number;
  y: number;
  sizePx: number;
  borderRadiusPx: number;
  glassOpacity: number;
  iconOpacity: number;
  labelOpacity: number;
  coreGlowOpacity: number;
  progress: number;
}

export const AURA_MORPH_DURATION_MS = 280;
export const AURA_SPECK_SIZE_PX = 3;
export const AURA_PILL_SIZE_PX = 48;

/**
 * Single source of truth for the 3 existing swirling star-dust particles inside the
 * AURA orb's original 2,600-point cloud that subtly highlight (~3px + brighter core)
 * when context items are ready.
 *
 * Their radii (1.20..1.28), polar angles (within the cloud's natural ±1.15 band), and
 * speeds (±0.21..0.28) match the ambient dust cloud's exact natural distribution while
 * keeping |y| >= 0.84 so they orbit continuously around the perimeter silhouette without
 * vanishing behind the 0.81 core sphere.
 */
export const CONTEXT_DUST_SPECS: readonly ContextDustParticleSpec[] = [
  {
    slotIndex: 0,
    angle: 2.38,
    phi: 0.78, // upper-left/perimeter swirl (cos(0.78)*1.24 ≈ +0.88)
    radius: 1.24,
    size: 1.35,
    phase: 0.19,
    speed: 0.26,
  },
  {
    slotIndex: 1,
    angle: 0.68,
    phi: 0.72, // upper-right/crown swirl (cos(0.72)*1.22 ≈ +0.92)
    radius: 1.22,
    size: 1.42,
    phase: 0.53,
    speed: -0.22,
  },
  {
    slotIndex: 2,
    angle: 4.35,
    phi: 2.34, // lower-perimeter swirl (cos(2.34)*1.24 ≈ -0.86)
    radius: 1.24,
    size: 1.28,
    phase: 0.81,
    speed: 0.24,
  },
];

/**
 * Evaluates a dust particle's exact 3D local position inside the Three.js orb scene.
 * Matches `DUST_VERTEX_SHADER` in `auraThreeScene.ts` equation-for-equation so JS screen
 * projection aligns pixel-for-pixel with the rendered WebGL `gl_Point`.
 */
export function evalDustParticleLocalPosition(
  spec: ContextDustParticleSpec,
  time: number,
  fluidity: number,
  audioPulse: number,
  isContextActive: boolean
): { x: number; y: number; z: number } {
  const t = time * (0.42 + 0.25 * fluidity);
  const ang = spec.angle + t * spec.speed + Math.sin(t * 0.7 + spec.phase) * 0.22;
  const phi = spec.phi + Math.cos(t * 0.55 + spec.phase * 1.3) * 0.14;
  const radialWave =
    Math.sin(ang * 3.0 - t * 1.1 + spec.phase) * 0.055 +
    Math.cos(phi * 4.0 + t * 0.9) * 0.035;
  const audioScale = isContextActive ? 0.04 : 0.08;
  const r = spec.radius + radialWave + audioPulse * audioScale;

  const sinPhi = Math.sin(phi);
  return {
    x: sinPhi * Math.cos(ang) * r,
    y: Math.cos(phi) * r,
    z: sinPhi * Math.sin(ang) * r,
  };
}

/**
 * Smooth underdamped spring curve normalized to [0, 1] over ~280ms for outward bloom.
 * Starts at 0.0, glides rapidly with a subtle ~3.8% organic spring overshoot, and settles at 1.0.
 */
export function evalBloomSpringProgress(elapsedMs: number, durationMs = AURA_MORPH_DURATION_MS): number {
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return 1;
  const t = elapsedMs / durationMs;
  const decay = 6.2;
  const freq = 7.6;
  const raw = (u: number) =>
    1 - Math.exp(-decay * u) * (Math.cos(freq * u) + (decay / freq) * Math.sin(freq * u));
  const endVal = raw(1);
  return raw(t) / endVal;
}

/**
 * Smooth critically-damped return curve from 1 -> 0 over ~280ms for reverse collapse back
 * into the exact 3px dust speck (zero overshoot past the dust origin).
 */
export function evalCollapseReturnProgress(
  elapsedMs: number,
  durationMs = AURA_MORPH_DURATION_MS
): number {
  if (elapsedMs <= 0) return 1;
  if (elapsedMs >= durationMs) return 0;
  const t = elapsedMs / durationMs;
  const k = 7.2;
  const raw = (u: number) => Math.exp(-k * u) * (1 + k * u);
  const endVal = raw(1);
  return Math.max(0, Math.min(1, (raw(t) - endVal) / (1 - endVal)));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes the continuous shared-element visual state of a single dust speck morphing
 * between its live 3px WebGL position (`origin`) and its expanded 48px frosted-glass
 * app pill (`target`) for a given spring `progress` (0 = 3px speck, 1 = 48px pill).
 */
export function interpolateDustMorphFrame(
  origin: Point2D,
  target: Point2D,
  progress: number
): DustMorphVisualState {
  const clamped = clamp01(progress);
  // Allow subtle spring position overshoot (~3.8%) while keeping visual opacities clamped to [0, 1]
  const x = origin.x + (target.x - origin.x) * progress;
  const y = origin.y + (target.y - origin.y) * progress;
  const sizePx = Math.max(
    AURA_SPECK_SIZE_PX,
    AURA_SPECK_SIZE_PX + (AURA_PILL_SIZE_PX - AURA_SPECK_SIZE_PX) * progress
  );
  const borderRadiusPx = sizePx * 0.5;
  const glassOpacity = smoothstep(0.08, 0.55, clamped);
  const iconOpacity = smoothstep(0.28, 0.76, clamped);
  const labelOpacity = smoothstep(0.58, 0.96, clamped);
  const coreGlowOpacity = 1 - smoothstep(0.06, 0.48, clamped);

  return {
    x,
    y,
    sizePx,
    borderRadiusPx,
    glassOpacity,
    iconOpacity,
    labelOpacity,
    coreGlowOpacity,
    progress,
  };
}
