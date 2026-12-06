import * as THREE from 'three';
import type { RgbTriplet } from './artifactConfig';
import {
  CONTEXT_DUST_SPECS,
  evalDustParticleLocalPosition,
  type Point2D,
} from './auraDustMorph';

export interface AuraFrameUniforms {
  time: number;
  contextTime: number;
  contextReadyCount: number;
  contextHidden: number;
  morph: number;
  fluidity: number;
  starDensity: number;
  dispersion: number;
  brightness: number;
  breathe: number;
  audioPulse: number;
  opalBlend: number;
  lightBackdrop: number;
  pointerX: number;
  pointerY: number;
  pointerActive: number;
  primary: RgbTriplet;
  secondary: RgbTriplet;
  highlight: RgbTriplet;
  starColor: RgbTriplet;
}

export interface AuraThreeController {
  resize: (cssWidth: number, cssHeight: number) => void;
  render: (u: AuraFrameUniforms, dt: number) => void;
  getContextSpeckOffsets: (count: number) => Point2D[];
  isSoftwareGl: boolean;
  scheduleNext: (cb: () => void) => () => void;
  dispose: () => void;
}

let cachedSoftwareGl: boolean | null = null;

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, WARP) via GPU renderer string.
 * Used strictly for rendering cost (pixel ratio, AA, frame pacing) — never alters scene content.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

// Shared Ashima 3D Simplex Noise & Organic 4-Morphology Displacement
const SHARED_NOISE_AND_MORPH_GLSL = `
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  mat2 rot2d(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  // Smooth C-infinity organic 3D surface displacement for the sole Opalescent Orb form
  // Uses buttery low-frequency surface-tension swells (never bumpy/crinkled plastic)
  vec3 evalMorphSurface(vec3 dir, float baseR, float t, float fluid, float morph, float breathe, float audioPulse) {
    float scalePulse = breathe * (1.0 + 0.015 * sin(t * 1.25) + audioPulse * 0.042);
    vec3 p = dir;

    // Broad, silky zero-gravity water-droplet surface-tension undulations
    float w1 = snoise(p * 1.12 + vec3(t * 0.22, -t * 0.18, t * 0.15));
    float w2 = snoise(p * 1.85 - vec3(t * 0.14, t * 0.19, -t * 0.12));
    float r = baseR * (1.0 + (w1 * 0.036 + w2 * 0.010) * fluid + morph * 0.0);
    return p * r * scalePulse;
  }

  vec3 computeDisplacedNormal(vec3 dir, float baseR, float t, float fluid, float morph, float breathe, float audioPulse) {
    vec3 up = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tangent = normalize(cross(up, dir));
    vec3 bitangent = normalize(cross(dir, tangent));
    float eps = 0.022;
    vec3 p0 = evalMorphSurface(dir, baseR, t, fluid, morph, breathe, audioPulse);
    vec3 pT = evalMorphSurface(normalize(dir + tangent * eps), baseR, t, fluid, morph, breathe, audioPulse);
    vec3 pB = evalMorphSurface(normalize(dir + bitangent * eps), baseR, t, fluid, morph, breathe, audioPulse);
    vec3 n = normalize(cross(pT - p0, pB - p0));
    return dot(n, dir) < 0.0 ? -n : n;
  }
`;

// LAYER 1: Deep Rotating Velvet Obsidian-Cobalt-Cyan Vortex Core + Smooth Hair-Fine Optical Grooves + Gleb Starlight
const CORE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uMorph;
  uniform float uFluidity;
  uniform float uBreathe;
  uniform float uAudioPulse;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalDir;

  ${SHARED_NOISE_AND_MORPH_GLSL}

  void main() {
    vec3 dir = normalize(position);
    float baseR = length(position);
    float coreT = uTime - 0.12;
    vec3 displaced = evalMorphSurface(dir, baseR, coreT, uFluidity * 0.82, uMorph, uBreathe, uAudioPulse);
    vec3 nObj = computeDisplacedNormal(dir, baseR, coreT, uFluidity * 0.82, uMorph, uBreathe, uAudioPulse);

    vLocalDir = dir;
    vNormalView = normalize(normalMatrix * nObj);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = `
  precision highp float;

  uniform float uTime;
  uniform float uFluidity;
  uniform float uBrightness;
  uniform float uAudioPulse;
  uniform float uOpalBlend;
  uniform float uLightBackdrop;
  uniform vec3 uColPrimary;
  uniform vec3 uColSecondary;
  uniform vec3 uColHighlight;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalDir;

  ${SHARED_NOISE_AND_MORPH_GLSL}

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float NoV = clamp(dot(N, V), 0.0, 1.0);
    float t = uTime;

    // Smooth 3D orbital tumble of the deep vortex dipole (black crescent <-> cobalt <-> electric cyan)
    vec3 q = vLocalDir;
    q.xy = rot2d(t * 0.36) * q.xy;
    q.xz = rot2d(t * 0.24 + 0.45) * q.xz;
    q.yz = rot2d(sin(t * 0.18) * 0.48) * q.yz;

    // Broad, silky single-octave fluid wave (zero noisy fingerprint squiggles!)
    float broadWave = snoise(q * 0.92 + vec3(t * 0.15, -t * 0.12, t * 0.10));

    // Dramatic bipolar gradient across the sphere:
    // Negative -> deep ink-black crescent; Zero -> electric ultramarine cobalt; Positive -> blazing icy cyan
    float dipole = dot(q, normalize(vec3(0.32, 0.84, 0.44))) + broadWave * (0.28 * uFluidity);

    // Signature Video #2 HAIR-FINE SMOOTH PARALLEL OPTICAL-FIBER GROOVES (ultra-fine silky, zero corduroy!)
    vec3 strandDir = normalize(vec3(0.76, -0.58, 0.28));
    float curvedCoord = dot(q, strandDir) + 0.12 * (q.y * q.y - q.x * q.x) + broadWave * 0.04;
    float fineThread = pow(0.5 + 0.5 * sin(curvedCoord * 142.0 - t * 0.9), 2.6);
    float microShimmer = pow(0.5 + 0.5 * sin(curvedCoord * 68.0 - t * 0.65), 2.2);

    // Opal Pearl (Default): Exact Video #2 Velvet Ink-Black -> Royal Ultramarine -> Electric Cyan + Video #1 White-Aqua Starlight
    vec3 opalAbyss = vec3(0.006, 0.008, 0.042);
    vec3 opalCobalt = vec3(0.015, 0.095, 0.860);
    vec3 opalCyan = vec3(0.015, 0.830, 1.000);
    vec3 opalStar = vec3(0.940, 0.995, 1.000);

    // Chromatic Aurora palettes: same dramatic velvet-black depth + jewel saturation
    vec3 chromaAbyss = mix(vec3(0.010, 0.007, 0.028), uColSecondary * 0.13, 0.38);
    vec3 chromaDeep = pow(max(uColSecondary, vec3(0.02)), vec3(1.25)) * 0.86;
    vec3 chromaBright = mix(uColPrimary, uColHighlight, 0.28);
    vec3 chromaStar = mix(uColHighlight, vec3(1.0), 0.74);

    vec3 colAbyss = mix(chromaAbyss, opalAbyss, uOpalBlend);
    vec3 colDeep = mix(chromaDeep, opalCobalt, uOpalBlend);
    vec3 colBright = mix(chromaBright, opalCyan, uOpalBlend);
    vec3 colStar = mix(chromaStar, opalStar, uOpalBlend);

    // Bold high-contrast velvet transition (unmistakable ink-black crescent + vivid cobalt heart + blazing cyan glow!)
    float tCobalt = smoothstep(-0.52, -0.02, dipole);
    float tCyan = smoothstep(0.04, 0.58, dipole);
    float tHot = smoothstep(0.52, 0.98, dipole);

    vec3 coreCol = mix(colAbyss, colDeep, tCobalt);
    coreCol = mix(coreCol, colBright, tCyan);
    coreCol = mix(coreCol, colStar, tHot * 0.42);

    // Etch the whisper-fine parallel curved threads delicately across the spherical gradient
    float threadMask = smoothstep(0.18, 0.78, NoV);
    vec3 threadCol = mix(colDeep * 0.75 + vec3(0.06, 0.16, 0.38), colStar, tCyan * 0.78 + 0.12);
    coreCol += threadCol * (fineThread * 0.135 + microShimmer * 0.032) * threadMask;

    // Gleb Video #1 fusion: soft luminous pearlescent inner glow & subtle radial silk sheen on the bright cyan shoulder
    vec3 glebAxis = normalize(vec3(0.24, 0.62, 0.75));
    float dGleb = length(q - glebAxis);
    float glebGlow = exp(-dGleb * dGleb * 4.8) * (0.36 + 0.12 * sin(t * 1.45) + uAudioPulse * 0.24);
    coreCol += colStar * glebGlow;

    // Preserve deep velvet shadow contrast while letting bright highlights breathe
    coreCol *= (0.86 + 0.22 * pow(NoV, 0.55)) * clamp(uBrightness, 0.88, 1.24);
    coreCol = clamp(coreCol, 0.0, 1.0);

    // Seamless spherical feather into the thick gleaming pearlescent liquid-glass jacket
    float alpha = smoothstep(0.06, 0.52, NoV);
    gl_FragColor = vec4(coreCol, alpha);
  }
`;

// LAYER 2: Thick Silky Pearlescent Liquid-Glass Outer Membrane (Gleb Opal Sheen + Video #2 Molten Glass Jacket)
const GLASS_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uMorph;
  uniform float uFluidity;
  uniform float uBreathe;
  uniform float uAudioPulse;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalDir;

  ${SHARED_NOISE_AND_MORPH_GLSL}

  void main() {
    vec3 dir = normalize(position);
    float baseR = length(position);
    vec3 displaced = evalMorphSurface(dir, baseR, uTime, uFluidity, uMorph, uBreathe, uAudioPulse);
    vec3 nObj = computeDisplacedNormal(dir, baseR, uTime, uFluidity, uMorph, uBreathe, uAudioPulse);

    vLocalDir = dir;
    vNormalView = normalize(normalMatrix * nObj);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const GLASS_FRAGMENT_SHADER = `
  precision highp float;

  uniform float uTime;
  uniform float uFluidity;
  uniform float uDispersion;
  uniform float uBrightness;
  uniform float uAudioPulse;
  uniform float uOpalBlend;
  uniform float uLightBackdrop;
  uniform vec3 uColPrimary;
  uniform vec3 uColSecondary;
  uniform vec3 uColHighlight;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalDir;

  ${SHARED_NOISE_AND_MORPH_GLSL}

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float NoV = clamp(dot(N, V), 0.0, 1.0);
    float t = uTime;

    // Thick silky Fresnel meniscus profile:
    // Center (NoV > 0.62): crystal-clear glass lens revealing the velvet obsidian/cobalt/cyan grooved core
    // Rim (NoV < 0.62): thick, creamy, luminous pure-white molten-glass pearl jacket
    float rimCurve = pow(1.0 - NoV, 1.55);
    float creamyBand = smoothstep(0.28, 0.72, 1.0 - NoV);
    float razorLip = pow(1.0 - NoV, 5.4);

    // Silky smooth longitudinal glass fold streaks running cleanly around the white pearlescent ring
    float smoothFlow = snoise(vLocalDir * 1.45 + vec3(t * 0.18, -t * 0.14, t * 0.12));
    float silkyStreaks = 0.5 + 0.5 * sin((1.0 - NoV) * 16.0 + smoothFlow * 2.1 - t * 0.65);
    float glassRibbons = pow(silkyStreaks, 2.2) * creamyBand;

    // Studio softbox curved reflections
    vec3 R = reflect(-V, N);
    vec3 L1 = normalize(vec3(0.42, 0.74, 0.52));
    vec3 L2 = normalize(vec3(-0.60, 0.42, 0.68));
    vec3 L3 = normalize(vec3(0.18, -0.76, 0.62));
    float specKey = pow(max(0.0, dot(R, L1)), 22.0);
    float specFill = pow(max(0.0, dot(R, L2)), 8.0);
    float specWarm = pow(max(0.0, dot(R, L3)), 6.0);

    // Gleb Video #1 thin-film opalescent mother-of-pearl refraction along the undulating white glass ring
    float upperCyanArc = smoothstep(-0.18, 0.80, N.x * 0.52 + N.y * 0.85);
    float lowerLavenderArc = smoothstep(-0.12, 0.78, -N.x * 0.65 - N.y * 0.52);
    float bottomPeachArc = smoothstep(0.14, -0.76, N.x * 0.25 + N.y * 0.90);

    vec3 opalPearl = vec3(0.995, 0.998, 1.000);
    opalPearl = mix(opalPearl, vec3(0.80, 0.97, 1.00), upperCyanArc * 0.36);
    opalPearl = mix(opalPearl, vec3(0.92, 0.89, 1.00), lowerLavenderArc * 0.28);
    opalPearl = mix(opalPearl, vec3(1.00, 0.94, 0.95), bottomPeachArc * 0.20 * uDispersion);

    vec3 chromaPearl = mix(vec3(0.97, 0.99, 1.00), mix(uColHighlight, vec3(1.0), 0.62), 0.42);
    vec3 basePearl = mix(chromaPearl, opalPearl, uOpalBlend);

    // Creamy luminous glass shading (gleaming pure-white pearl brighter than Alabaster, silky frosted-pearl on Obsidian!)
    vec3 innerGlassTint = mix(
      mix(uColPrimary * 0.45 + vec3(0.48, 0.56, 0.68), vec3(0.92, 0.95, 0.99), uLightBackdrop),
      mix(vec3(0.66, 0.88, 1.00), vec3(0.93, 0.96, 1.00), uLightBackdrop),
      uOpalBlend
    );
    vec3 col = mix(innerGlassTint, basePearl, 0.72 + 0.28 * glassRibbons);

    // Crisp glossy liquid-glass specular sweeps
    vec3 specCyan = mix(uColHighlight, vec3(0.68, 0.98, 1.00), uOpalBlend);
    col += vec3(1.0) * specKey * (0.74 + 0.20 * uAudioPulse);
    col += specCyan * specFill * 0.30;
    col += mix(vec3(1.0, 0.95, 0.98), uColPrimary, 0.20) * specWarm * 0.18;

    // Razor-thin optical glass meniscus contour lip:
    // On Alabaster: crisp azure-cyan upper lip + cool steel-indigo bottom lip (exact Video #2 glass edge!)
    // On Obsidian: pure luminous icy-cyan & gleaming pearl-white glass rim
    vec3 lightLipCol = mix(
      mix(uColPrimary * 0.82, vec3(0.30, 0.36, 0.52), 0.38),
      mix(vec3(0.04, 0.68, 1.00), vec3(0.32, 0.36, 0.50), smoothstep(0.30, -0.52, N.y)),
      uOpalBlend
    );
    vec3 darkLipCol = mix(
      mix(uColHighlight, vec3(1.0), 0.58),
      mix(vec3(0.62, 0.97, 1.00), vec3(1.0, 1.0, 1.0), 0.58),
      uOpalBlend
    );
    col = mix(col, mix(darkLipCol, lightLipCol, uLightBackdrop), razorLip * mix(0.76, 0.82, uLightBackdrop));

    // Crystal-clear center window (alpha ~0.025), thick creamy luminous pure-white pearl jacket around the rim (~0.97)
    float centerGlass = 0.025 + specKey * 0.40 + specFill * 0.10;
    float jacketAlpha = clamp(centerGlass + rimCurve * mix(0.88, 0.98, uLightBackdrop) + glassRibbons * 0.22, 0.0, 0.98);

    col *= clamp(uBrightness, 0.92, 1.24);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), jacketAlpha);
  }
`;

// LAYER 3: Swirling Micro-Dust Cloud (2,600 Crisp Sub-Pixel 3D Points)
// Context readiness binds strictly to N existing particles in this cloud (no added blobs).
const DUST_VERTEX_SHADER = `
  attribute float aAngle;
  attribute float aPhi;
  attribute float aRadius;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aContextSlot;

  uniform float uTime;
  uniform float uContextTime;
  uniform float uContextReadyCount;
  uniform float uContextHidden;
  uniform float uFluidity;
  uniform float uStarDensity;
  uniform float uPixelRatio;
  uniform float uAudioPulse;
  uniform float uViewportScale;

  varying float vAlpha;
  varying float vTintMix;
  varying float vContextGlow;

  void main() {
    float isContextActive = step(-0.5, aContextSlot) * step(aContextSlot + 0.5, uContextReadyCount);
    float activeTime = mix(uTime, uContextTime, isContextActive);
    float t = activeTime * (0.42 + 0.25 * uFluidity);
    float ang = aAngle + t * aSpeed + sin(t * 0.7 + aPhase) * 0.22;
    float phi = aPhi + cos(t * 0.55 + aPhase * 1.3) * 0.14;

    // Gentle radial breathing drift hugging the undulating liquid-glass silhouette
    float radialWave = sin(ang * 3.0 - t * 1.1 + aPhase) * 0.055 + cos(phi * 4.0 + t * 0.9) * 0.035;
    float audioScale = mix(0.08, 0.04, isContextActive);
    float r = aRadius + radialWave + uAudioPulse * audioScale;

    vec3 pos = vec3(
      sin(phi) * cos(ang),
      cos(phi),
      sin(phi) * sin(ang)
    ) * r;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Original ambient dust stays tiny 1px-2px; N ready specks subtly step up to ~3px
    float basePx = aSize * uPixelRatio * uViewportScale;
    float ambientSize = clamp(basePx * (6.2 / max(2.2, -mvPos.z)), 1.0, 2.35 * uPixelRatio);
    float contextSize = clamp(3.2 * uPixelRatio, 2.9, 6.8);
    gl_PointSize = mix(ambientSize, contextSize, isContextActive);

    float twinkle = 0.45 + 0.55 * sin(uTime * (1.8 + aSpeed * 4.5) + aPhase * 6.2831);
    float outerFade = smoothstep(1.48, 0.94, r);
    float ambientAlpha = twinkle * outerFade * clamp(uStarDensity, 0.0, 1.0);
    float contextAlpha = (0.88 + 0.12 * sin(uTime * 2.5 + aPhase * 6.2831)) * (1.0 - uContextHidden);

    vAlpha = mix(ambientAlpha, contextAlpha, isContextActive);
    vTintMix = fract(aPhase * 3.71);
    vContextGlow = isContextActive;
  }
`;

const DUST_FRAGMENT_SHADER = `
  precision highp float;

  uniform float uOpalBlend;
  uniform float uLightBackdrop;
  uniform vec3 uColPrimary;
  uniform vec3 uColSecondary;
  uniform vec3 uColHighlight;
  uniform vec3 uColStar;

  varying float vAlpha;
  varying float vTintMix;
  varying float vContextGlow;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    if (d > 0.5) discard;

    // Crisp pinpoint circular micro-speck
    float disc = smoothstep(0.5, 0.14, d);
    // Subtle brighter core glow reserved strictly for the N ready dust specks (~3px)
    float coreHotspot = exp(-d * d * 18.0);
    float softEdge = smoothstep(0.5, 0.04, d);

    // On Alabaster (light): crisp saturated electric azure & deep cobalt stipple dust
    // On Obsidian (dark): glowing icy-cyan & pearlescent starlight motes
    vec3 opalLightDust = mix(vec3(0.06, 0.58, 0.98), vec3(0.12, 0.34, 0.92), vTintMix);
    vec3 opalDarkDust = mix(vec3(0.32, 0.90, 1.00), vec3(0.94, 0.98, 1.00), vTintMix);

    vec3 chromaLightDust = mix(uColPrimary * 0.85, uColSecondary * 0.85, vTintMix);
    vec3 chromaDarkDust = mix(uColHighlight, uColStar, vTintMix);

    vec3 col = mix(
      mix(chromaDarkDust, chromaLightDust, uLightBackdrop),
      mix(opalDarkDust, opalLightDust, uLightBackdrop),
      uOpalBlend
    );

    vec3 brightCoreCol = mix(col, vec3(1.0, 1.0, 1.0), 0.72 * coreHotspot + 0.20);
    col = mix(col, brightCoreCol, vContextGlow);

    float shape = mix(disc, max(disc, softEdge * 0.86), vContextGlow);
    float opacityBoost = mix(mix(0.82, 0.72, uLightBackdrop), 0.98, vContextGlow);
    gl_FragColor = vec4(col, shape * vAlpha * opacityBoost);
  }
`;

// LAYER 4: Whisper-Thin Concentric Kinetic Orbital Arc Ribbons
const ARC_VERTEX_SHADER = `
  attribute vec2 aArcUv;
  varying vec2 vArcUv;

  void main() {
    vArcUv = aArcUv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARC_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uIsFullRing;

  varying vec2 vArcUv;

  void main() {
    // Razor-clean antialiased cross-section across the thin ribbon width
    float across = 1.0 - abs(vArcUv.y * 2.0 - 1.0);
    float stroke = smoothstep(0.0, 0.55, across);

    // Smooth parabolic fade at both ends for sweeping kinetic arcs
    float alongFade = mix(pow(sin(clamp(vArcUv.x, 0.0, 1.0) * 3.14159265), 1.45), 1.0, uIsFullRing);
    float alpha = stroke * alongFade * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

// LAYER 5: Subtle Ambient Halo / Grounded Studio Shadow Plane Behind the Vessel
const HALO_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT_SHADER = `
  precision highp float;

  uniform float uOpalBlend;
  uniform float uLightBackdrop;
  uniform float uAudioPulse;
  uniform vec3 uColPrimary;
  uniform vec3 uColSecondary;

  varying vec2 vUv;

  void main() {
    float r = length((vUv - 0.5) * 2.0);
    if (r > 1.0) discard;

    if (uLightBackdrop > 0.5) {
      // Soft neutral gallery contact aura grounding the glass orb on Alabaster
      float sh = exp(-r * r * 3.2) * smoothstep(1.0, 0.42, r) * 0.11;
      gl_FragColor = vec4(vec3(0.45, 0.50, 0.62), sh);
    } else {
      // Deep atmospheric sapphire-cyan luminescence on Obsidian wallpaper
      float g1 = exp(-r * r * 3.6) * smoothstep(1.0, 0.35, r) * (0.34 + 0.10 * uAudioPulse);
      vec3 opalHalo = mix(vec3(0.05, 0.34, 0.88), vec3(0.08, 0.78, 1.00), exp(-r * r * 5.0));
      vec3 chromaHalo = mix(uColSecondary * 0.72, uColPrimary, exp(-r * r * 5.0));
      vec3 col = mix(chromaHalo, opalHalo, uOpalBlend);
      gl_FragColor = vec4(col, g1);
    }
  }
`;

function createRibbonArcGeometry(
  radius: number,
  thickness: number,
  startAngle: number,
  sweepAngle: number,
  segments: number
): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices: number[] = [];

  const innerR = radius - thickness * 0.5;
  const outerR = radius + thickness * 0.5;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const ang = startAngle + u * sweepAngle;
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    const vIdx = i * 2;
    positions[vIdx * 3] = c * innerR;
    positions[vIdx * 3 + 1] = s * innerR;
    positions[vIdx * 3 + 2] = 0;

    positions[(vIdx + 1) * 3] = c * outerR;
    positions[(vIdx + 1) * 3 + 1] = s * outerR;
    positions[(vIdx + 1) * 3 + 2] = 0;

    uvs[vIdx * 2] = u;
    uvs[vIdx * 2 + 1] = 0;
    uvs[(vIdx + 1) * 2] = u;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segments) {
      const a = vIdx;
      const b = vIdx + 1;
      const cIdx = vIdx + 2;
      const d = vIdx + 3;
      indices.push(a, b, cIdx, b, d, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aArcUv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createDustGeometry(count: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const phis = new Float32Array(count);
  const radii = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const contextSlots = new Float32Array(count);

  // Deterministic seeded PRNG for consistent organic mist distribution
  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 5 organic wispy mist clusters wrapping around the orb silhouette
  const clusterAngles = [0.35, 1.55, 2.75, 4.15, 5.45];

  for (let i = 0; i < count; i++) {
    if (i < CONTEXT_DUST_SPECS.length) {
      const spec = CONTEXT_DUST_SPECS[i];
      angles[i] = spec.angle;
      phis[i] = spec.phi;
      radii[i] = spec.radius;
      sizes[i] = spec.size;
      phases[i] = spec.phase;
      speeds[i] = spec.speed;
      contextSlots[i] = spec.slotIndex;

      positions[i * 3] = Math.sin(spec.phi) * Math.cos(spec.angle) * spec.radius;
      positions[i * 3 + 1] = Math.cos(spec.phi) * spec.radius;
      positions[i * 3 + 2] = Math.sin(spec.phi) * Math.sin(spec.angle) * spec.radius;
      continue;
    }

    const inCluster = rand() < 0.72;
    let ang: number;
    let r: number;
    if (inCluster) {
      const baseAng = clusterAngles[i % clusterAngles.length];
      ang = baseAng + (rand() - 0.5) * 1.45;
      // Exponential density hugging tightly near the undulating glass edge (0.94..1.38)
      r = 0.94 + Math.pow(rand(), 1.95) * 0.44;
    } else {
      ang = rand() * Math.PI * 2;
      r = 0.92 + Math.pow(rand(), 1.45) * 0.52;
    }

    // Concentrate slightly closer to the viewing plane so stipple wisps silhouette cleanly around the perimeter
    const phiSpread = (rand() - 0.5) * 2.0;
    const phi = Math.PI * 0.5 + Math.sign(phiSpread) * Math.pow(Math.abs(phiSpread), 1.35) * 1.15;

    angles[i] = ang;
    phis[i] = phi;
    radii[i] = r;
    sizes[i] = 0.95 + Math.pow(rand(), 2.2) * 1.65;
    phases[i] = rand();
    speeds[i] = (rand() < 0.5 ? 1 : -1) * (0.14 + rand() * 0.34);
    contextSlots[i] = -1.0;

    positions[i * 3] = Math.sin(phi) * Math.cos(ang) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(ang) * r;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
  geo.setAttribute('aPhi', new THREE.BufferAttribute(phis, 1));
  geo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aContextSlot', new THREE.BufferAttribute(contextSlots, 1));
  return geo;
}

export function createAuraThreeController(
  container: HTMLDivElement
): AuraThreeController | null {
  const isSoftwareGl = detectSoftwareWebGL();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  camera.position.set(0, 0, 5.9);

  // Composite 5-Part 3D Physical Vessel Assembly
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // Pre-allocated colors (zero per-frame GC)
  const cPrimary = new THREE.Color();
  const cSecondary = new THREE.Color();
  const cHighlight = new THREE.Color();
  const cStar = new THREE.Color();
  const cArcLight = new THREE.Color();
  const cArcDark = new THREE.Color();
  const cTrackLight = new THREE.Color(0x94a3b8);
  const cTrackDark = new THREE.Color(0x60a5fa);

  // 1. Background Ambient Halo / Studio Contact Shadow Plane
  const haloGeo = new THREE.PlaneGeometry(3.7, 3.7);
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX_SHADER,
    fragmentShader: HALO_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uOpalBlend: { value: 1 },
      uLightBackdrop: { value: 0 },
      uAudioPulse: { value: 0 },
      uColPrimary: { value: cPrimary },
      uColSecondary: { value: cSecondary },
    },
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.z = -1.25;
  haloMesh.renderOrder = 0;
  scene.add(haloMesh);

  // 2. Deep Swirling Grooved Core Sphere (79-82% diameter for exact molten-glass meniscus proportion)
  const coreGeo = new THREE.IcosahedronGeometry(0.81, 5);
  const coreMat = new THREE.ShaderMaterial({
    vertexShader: CORE_VERTEX_SHADER,
    fragmentShader: CORE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uFluidity: { value: 1 },
      uBrightness: { value: 1 },
      uBreathe: { value: 1 },
      uAudioPulse: { value: 0 },
      uOpalBlend: { value: 1 },
      uLightBackdrop: { value: 0 },
      uColPrimary: { value: cPrimary },
      uColSecondary: { value: cSecondary },
      uColHighlight: { value: cHighlight },
    },
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.renderOrder = 1;
  rootGroup.add(coreMesh);

  // 3. Thick Undulating Liquid-Glass / Opalescent Pearl Outer Membrane
  const glassGeo = new THREE.IcosahedronGeometry(0.98, 5);
  const glassMat = new THREE.ShaderMaterial({
    vertexShader: GLASS_VERTEX_SHADER,
    fragmentShader: GLASS_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uFluidity: { value: 1 },
      uDispersion: { value: 1 },
      uBrightness: { value: 1 },
      uBreathe: { value: 1 },
      uAudioPulse: { value: 0 },
      uOpalBlend: { value: 1 },
      uLightBackdrop: { value: 0 },
      uColPrimary: { value: cPrimary },
      uColSecondary: { value: cSecondary },
      uColHighlight: { value: cHighlight },
    },
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.renderOrder = 2;
  rootGroup.add(glassMesh);

  // 4. Real 3D GPU Swirling Micro-Dust Cloud (2,600 crisp points)
  const dustGeo = createDustGeometry(2600);
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERTEX_SHADER,
    fragmentShader: DUST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uContextTime: { value: 0 },
      uContextReadyCount: { value: 0 },
      uContextHidden: { value: 0 },
      uFluidity: { value: 1 },
      uStarDensity: { value: 0.72 },
      uPixelRatio: { value: pixelRatio },
      uAudioPulse: { value: 0 },
      uViewportScale: { value: 1.0 },
      uOpalBlend: { value: 1 },
      uLightBackdrop: { value: 0 },
      uColPrimary: { value: cPrimary },
      uColSecondary: { value: cSecondary },
      uColHighlight: { value: cHighlight },
      uColStar: { value: cStar },
    },
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.renderOrder = 3;
  dustPoints.frustumCulled = false;
  rootGroup.add(dustPoints);

  // 5. Concentric Whisper-Thin Kinetic Orbital Tracks & Sweeping Luminous Arcs
  const orbitGroup = new THREE.Group();
  rootGroup.add(orbitGroup);

  const trackSpecs = [
    { r: 1.24, w: 0.007, tiltX: 0.14, tiltY: -0.10 },
    { r: 1.44, w: 0.0065, tiltX: -0.11, tiltY: 0.14 },
    { r: 1.65, w: 0.006, tiltX: 0.08, tiltY: 0.09 },
  ];
  const trackMeshes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [haloGeo, coreGeo, glassGeo, dustGeo];
  const disposableMats: THREE.Material[] = [haloMat, coreMat, glassMat, dustMat];

  for (const spec of trackSpecs) {
    const g = createRibbonArcGeometry(spec.r, spec.w, 0, Math.PI * 2, 96);
    const m = new THREE.ShaderMaterial({
      vertexShader: ARC_VERTEX_SHADER,
      fragmentShader: ARC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x94a3b8) },
        uOpacity: { value: 0.14 },
        uIsFullRing: { value: 1.0 },
      },
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.set(spec.tiltX, spec.tiltY, 0);
    mesh.renderOrder = 4;
    orbitGroup.add(mesh);
    trackMeshes.push({ mesh, mat: m });
    disposableGeos.push(g);
    disposableMats.push(m);
  }

  const arcSpecs = [
    { r: 1.24, w: 0.013, sweep: 0.92, phase: 0.3, speed: 0.42, tiltX: 0.14, tiltY: -0.10 },
    { r: 1.44, w: 0.014, sweep: 1.12, phase: 2.1, speed: -0.34, tiltX: -0.11, tiltY: 0.14 },
    { r: 1.44, w: 0.011, sweep: 0.68, phase: 5.1, speed: -0.34, tiltX: -0.11, tiltY: 0.14 },
    { r: 1.65, w: 0.013, sweep: 0.85, phase: 1.1, speed: 0.28, tiltX: 0.08, tiltY: 0.09 },
    { r: 1.65, w: 0.010, sweep: 0.58, phase: 4.0, speed: 0.28, tiltX: 0.08, tiltY: 0.09 },
  ];
  const arcMeshes: {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    speed: number;
    phase: number;
  }[] = [];

  for (const spec of arcSpecs) {
    const g = createRibbonArcGeometry(spec.r, spec.w, 0, spec.sweep, 48);
    const m = new THREE.ShaderMaterial({
      vertexShader: ARC_VERTEX_SHADER,
      fragmentShader: ARC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x00c8ff) },
        uOpacity: { value: 0.72 },
        uIsFullRing: { value: 0.0 },
      },
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.set(spec.tiltX, spec.tiltY, spec.phase);
    mesh.renderOrder = 5;
    orbitGroup.add(mesh);
    arcMeshes.push({ mesh, mat: m, speed: spec.speed, phase: spec.phase });
    disposableGeos.push(g);
    disposableMats.push(m);
  }

  let currentCssWidth = 112;
  let currentCssHeight = 112;
  let currentViewportMin = 240;
  let lastContextTime = 2.4;
  let lastFluidity = 1.0;
  let lastAudioPulse = 0.0;
  const projVec = new THREE.Vector3();

  const resize = (cssWidth: number, cssHeight: number) => {
    const w = Math.max(16, Math.round(cssWidth));
    const h = Math.max(16, Math.round(cssHeight));
    currentCssWidth = w;
    currentCssHeight = h;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;

    // Fit orb + micro-dust + concentric orbital arcs cleanly in both small docked tiles & large studio canvas
    currentViewportMin = Math.min(w, h);
    const compactBoost = currentViewportMin < 150 ? 0.88 : 1.0;
    const baseZ = 5.85 * compactBoost;
    camera.position.z = aspect < 1 ? baseZ / Math.max(0.65, aspect) : baseZ;
    camera.updateProjectionMatrix();

    // Scale particle size gracefully by viewport size so specks stay razor-fine
    dustMat.uniforms.uViewportScale.value = THREE.MathUtils.clamp(currentViewportMin / 280, 0.58, 1.25);
  };

  let smoothRotX = 0;
  let smoothRotY = 0;

  const render = (u: AuraFrameUniforms, dt: number) => {
    cPrimary.setRGB(u.primary.r, u.primary.g, u.primary.b);
    cSecondary.setRGB(u.secondary.r, u.secondary.g, u.secondary.b);
    cHighlight.setRGB(u.highlight.r, u.highlight.g, u.highlight.b);
    cStar.setRGB(u.starColor.r, u.starColor.g, u.starColor.b);

    // Smooth pointer-driven 3D sculpture tilt (exponential damping)
    const targetRotY = u.pointerX * u.pointerActive * 0.42 + Math.sin(u.time * 0.24) * 0.14;
    const targetRotX = -u.pointerY * u.pointerActive * 0.34 + Math.cos(u.time * 0.19) * 0.10;
    smoothRotX = THREE.MathUtils.damp(smoothRotX, targetRotX, 6.5, dt);
    smoothRotY = THREE.MathUtils.damp(smoothRotY, targetRotY, 6.5, dt);
    rootGroup.rotation.set(smoothRotX, smoothRotY, 0);

    // Update Halo
    haloMat.uniforms.uOpalBlend.value = u.opalBlend;
    haloMat.uniforms.uLightBackdrop.value = u.lightBackdrop;
    haloMat.uniforms.uAudioPulse.value = u.audioPulse;

    // Update Deep Grooved Core
    coreMat.uniforms.uTime.value = u.time;
    coreMat.uniforms.uMorph.value = u.morph;
    coreMat.uniforms.uFluidity.value = u.fluidity;
    coreMat.uniforms.uBrightness.value = u.brightness;
    coreMat.uniforms.uBreathe.value = u.breathe;
    coreMat.uniforms.uAudioPulse.value = u.audioPulse;
    coreMat.uniforms.uOpalBlend.value = u.opalBlend;
    coreMat.uniforms.uLightBackdrop.value = u.lightBackdrop;

    // Update Thick Liquid-Glass Outer Shell
    glassMat.uniforms.uTime.value = u.time;
    glassMat.uniforms.uMorph.value = u.morph;
    glassMat.uniforms.uFluidity.value = u.fluidity;
    glassMat.uniforms.uDispersion.value = u.dispersion;
    glassMat.uniforms.uBrightness.value = u.brightness;
    glassMat.uniforms.uBreathe.value = u.breathe;
    glassMat.uniforms.uAudioPulse.value = u.audioPulse;
    glassMat.uniforms.uOpalBlend.value = u.opalBlend;
    glassMat.uniforms.uLightBackdrop.value = u.lightBackdrop;

    // Update Micro-Dust Cloud & Context-Bound Specks
    lastContextTime = u.contextTime;
    lastFluidity = u.fluidity;
    lastAudioPulse = u.audioPulse;
    dustMat.uniforms.uTime.value = u.time;
    dustMat.uniforms.uContextTime.value = u.contextTime;
    dustMat.uniforms.uContextReadyCount.value = u.contextReadyCount;
    dustMat.uniforms.uContextHidden.value = u.contextHidden;
    dustMat.uniforms.uFluidity.value = u.fluidity;
    dustMat.uniforms.uStarDensity.value = u.starDensity;
    dustMat.uniforms.uAudioPulse.value = u.audioPulse;
    dustMat.uniforms.uOpalBlend.value = u.opalBlend;
    dustMat.uniforms.uLightBackdrop.value = u.lightBackdrop;

    // Update Kinetic Orbital Guide Tracks & Sweeping Cyan Arcs
    const trackOpacity = u.lightBackdrop > 0.5 ? 0.14 : 0.16;
    const trackColor = u.lightBackdrop > 0.5 ? cTrackLight : cTrackDark;
    for (let i = 0; i < trackMeshes.length; i++) {
      trackMeshes[i].mat.uniforms.uColor.value.copy(trackColor);
      trackMeshes[i].mat.uniforms.uOpacity.value = trackOpacity * (0.75 + 0.25 * u.starDensity);
    }

    // Arc color: vibrant electric cyan on Opal Pearl, palette primary/highlight on Aurora palettes
    cArcLight.setRGB(
      THREE.MathUtils.lerp(u.primary.r * 0.9, 0.0, u.opalBlend),
      THREE.MathUtils.lerp(u.primary.g * 0.9, 0.72, u.opalBlend),
      THREE.MathUtils.lerp(u.primary.b * 0.95, 1.0, u.opalBlend)
    );
    cArcDark.setRGB(
      THREE.MathUtils.lerp(u.highlight.r, 0.22, u.opalBlend),
      THREE.MathUtils.lerp(u.highlight.g, 0.88, u.opalBlend),
      THREE.MathUtils.lerp(u.highlight.b, 1.0, u.opalBlend)
    );
    const activeArcColor = u.lightBackdrop > 0.5 ? cArcLight : cArcDark;
    const speedBoost = 1.0 + u.audioPulse * 1.45;
    const arcOpacity = (u.lightBackdrop > 0.5 ? 0.72 : 0.68) * (0.55 + 0.45 * u.starDensity);

    for (let i = 0; i < arcMeshes.length; i++) {
      const a = arcMeshes[i];
      a.mesh.rotation.z = a.phase + u.time * a.speed * speedBoost;
      a.mat.uniforms.uColor.value.copy(activeArcColor);
      a.mat.uniforms.uOpacity.value = arcOpacity;
    }

    renderer.render(scene, camera);
  };

  // Software-WebGL fenceSync frame pacing (prevents SwiftShader CPU starvation in headless environments)
  const scheduleNext = (cb: () => void): (() => void) => {
    if (!isSoftwareGl) {
      const id = window.requestAnimationFrame(cb);
      return () => window.cancelAnimationFrame(id);
    }
    let timerId = 0;
    let cancelled = false;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelled) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
      return () => {
        cancelled = true;
        window.clearTimeout(timerId);
        if (sync) gl.deleteSync(sync);
      };
    }
    timerId = window.setTimeout(cb, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  };

  const dispose = () => {
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    renderer.dispose();
    if (canvas.parentNode === container) {
      container.removeChild(canvas);
    }
  };

  // Projects the N highlighted dust specks from 3D world space into exact orb-centered CSS pixel offsets
  const getContextSpeckOffsets = (count: number): Point2D[] => {
    const n = Math.max(0, Math.min(CONTEXT_DUST_SPECS.length, Math.floor(count)));
    if (n === 0) return [];
    rootGroup.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    const halfW = currentCssWidth * 0.5;
    const halfH = currentCssHeight * 0.5;
    const out: Point2D[] = [];
    for (let i = 0; i < n; i += 1) {
      const local = evalDustParticleLocalPosition(
        CONTEXT_DUST_SPECS[i],
        lastContextTime,
        lastFluidity,
        lastAudioPulse,
        true
      );
      projVec.set(local.x, local.y, local.z).applyMatrix4(rootGroup.matrixWorld).project(camera);
      out.push({
        x: Math.round(projVec.x * halfW * 10) / 10,
        y: Math.round(-projVec.y * halfH * 10) / 10,
      });
    }
    return out;
  };

  return {
    resize,
    render,
    getContextSpeckOffsets,
    isSoftwareGl,
    scheduleNext,
    dispose,
  };
}
