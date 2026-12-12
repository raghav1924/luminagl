import { ICON_DEFINITIONS } from './iconMask.js';

/**
 * Supported WebGL2 shader modes for LuminaGL.
 */
export const SHADER_MODES = {
  'silk-strands': {
    id: 'silk-strands',
    name: 'Silk Strands',
    modeIndex: 0,
    description: 'Flowing silk filaments radiating along the icon contour normal.',
  },
  'chromatic-rays': {
    id: 'chromatic-rays',
    name: 'Chromatic Rays',
    modeIndex: 1,
    description: 'Volumetric prism rays with RGB dispersion from icon edges.',
  },
  'liquid-caustics': {
    id: 'liquid-caustics',
    name: 'Liquid Caustics',
    modeIndex: 2,
    description: 'Refracted caustic interference ripples warped by the icon SDF.',
  },
  'aurora-mist': {
    id: 'aurora-mist',
    name: 'Aurora Mist',
    modeIndex: 3,
    description: 'Layered atmospheric aurora curtains drifting around the icon halo.',
  },
};

export const SHADER_MODE_LIST = Object.values(SHADER_MODES);

/**
 * Default preset configurations matching each shader mode.
 */
export const PRESET_CONFIGS = {
  'silk-strands': {
    mode: 'silk-strands',
    speed: 1.0,
    scale: 1.0,
    dispersion: 0.45,
    rayDensity: 12.0,
    fadeInMs: 900,
    lightMode: false,
    colors: {
      primary: [0.38, 0.49, 0.98],
      secondary: [0.68, 0.34, 0.96],
      accent: [0.22, 0.85, 0.92],
    },
  },
  'chromatic-rays': {
    mode: 'chromatic-rays',
    speed: 1.15,
    scale: 1.05,
    dispersion: 0.82,
    rayDensity: 18.0,
    fadeInMs: 850,
    lightMode: false,
    colors: {
      primary: [0.98, 0.42, 0.58],
      secondary: [0.42, 0.62, 0.99],
      accent: [0.99, 0.82, 0.35],
    },
  },
  'liquid-caustics': {
    mode: 'liquid-caustics',
    speed: 0.85,
    scale: 1.1,
    dispersion: 0.55,
    rayDensity: 10.0,
    fadeInMs: 1000,
    lightMode: false,
    colors: {
      primary: [0.16, 0.82, 0.88],
      secondary: [0.25, 0.45, 0.95],
      accent: [0.55, 0.96, 0.78],
    },
  },
  'aurora-mist': {
    mode: 'aurora-mist',
    speed: 0.75,
    scale: 0.95,
    dispersion: 0.38,
    rayDensity: 8.0,
    fadeInMs: 1100,
    lightMode: false,
    colors: {
      primary: [0.22, 0.92, 0.68],
      secondary: [0.48, 0.36, 0.95],
      accent: [0.92, 0.45, 0.82],
    },
  },
};

export const VERTEX_SHADER_GLSL = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPos;
out vec2 vUv;

void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_GLSL = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uIconTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uFade;
uniform vec2 uMouse;
uniform float uDispersion;
uniform float uSpeed;
uniform float uScale;
uniform float uRayDensity;
uniform float uLightMode;
uniform int uMode;

uniform vec3 uColorPrimary;
uniform vec3 uColorSecondary;
uniform vec3 uColorAccent;

#define PI 3.14159265359
#define TAU 6.28318530718

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += amp * valueNoise(p);
    p = rot * p * 2.05;
    amp *= 0.5;
  }
  return v;
}

vec4 sampleIcon(vec2 uv) {
  vec2 clamped = clamp(uv, 0.0, 1.0);
  vec4 tex = texture(uIconTex, clamped);
  float inBounds = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return tex * inBounds;
}

vec2 computeIconUv(vec2 screenUv, vec2 parallax) {
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 centered = screenUv - 0.5;
  centered.x *= aspect;
  centered -= parallax * 0.08;
  centered /= max(uScale, 0.15);
  // Flip Y so Canvas2D top-down texture aligns upright
  return vec2(centered.x + 0.5, 0.5 - centered.y);
}

void main() {
  vec2 parallax = (uMouse - 0.5) * 2.0;
  vec2 iconUv = computeIconUv(vUv, parallax);

  vec4 iconSample = sampleIcon(iconUv);
  float iconMask = iconSample.r;
  float distField = iconSample.g;
  float signedField = iconSample.b;

  // Finite-difference contour gradient from the distance field
  float eps = 0.008;
  float dR = sampleIcon(iconUv + vec2(eps, 0.0)).g;
  float dL = sampleIcon(iconUv - vec2(eps, 0.0)).g;
  float dT = sampleIcon(iconUv + vec2(0.0, eps)).g;
  float dB = sampleIcon(iconUv - vec2(0.0, eps)).g;
  vec2 grad = vec2(dR - dL, dT - dB);
  float gradLen = length(grad);
  vec2 contourDir = gradLen > 1e-4 ? grad / gradLen : normalize(iconUv - 0.5 + 1e-4);

  // Polar coordinates aligned to contour gradient
  vec2 p = iconUv - 0.5;
  float radius = length(p);
  float contourAngle = atan(contourDir.y, contourDir.x);
  float radialAngle = atan(p.y, p.x);
  float blendedAngle = mix(radialAngle, contourAngle, 0.65);

  float t = uTime * max(uSpeed, 0.0);
  float density = max(uRayDensity, 1.0);
  float disp = clamp(uDispersion, 0.0, 2.0) * 0.14;

  vec3 colR = vec3(0.0);
  vec3 colG = vec3(0.0);
  vec3 colB = vec3(0.0);

  float halo = smoothstep(0.02, 0.92, distField) * (1.0 - iconMask * 0.35);
  float edgeGlow = exp(-abs(signedField - 0.5) * 24.0);

  if (uMode == 0) {
    // 0: Planes-Grade Kaleidoscope Silk Strands (Exact radial leaf-vein fiber geometry)
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 screenP = (vUv - 0.5) * vec2(aspect, 1.0);
    // Focal convergence point sits slightly above center (behind the chrome icon)
    vec2 focal = vec2(0.0, 0.16) + parallax * 0.04;
    vec2 q = screenP - focal;
    float sRad = length(q);
    float a = atan(q.y, q.x);

    // Subtle icon contour warp near the focal emblem
    vec2 boxFade = smoothstep(0.0, 0.22, iconUv) * smoothstep(1.0, 0.78, iconUv);
    float iconPull = exp(-sRad * 4.0) * boxFade.x * boxFade.y;
    a += atan(contourDir.y, contourDir.x) * iconPull * 0.12;

    // 5-fold kaleidoscope mirror fold -> creates crisp feather/leaf-vein creases
    float sectors = 5.0;
    float sectorSize = TAU / sectors;
    float folded = abs(mod(a + PI + t * 0.025, sectorSize) - sectorSize * 0.5);

    // Smooth sweeping parabolic curvature along each radial vein
    float bend = folded + 0.38 * sin(sRad * 2.1 - folded * 2.2 - t * 0.14);

    // Ultra-fine, high-frequency hairline silk fibers (1D-stretched along radial veins)
    float nMacro = valueNoise(vec2(bend * 18.0, sRad * 0.55 - t * 0.06));
    float nFine = valueNoise(vec2(bend * 64.0, sRad * 0.85 - t * 0.09));
    float nMicro = valueNoise(vec2(bend * 150.0, sRad * 1.15 - t * 0.11));
    float hair = 0.5 + 0.5 * sin(bend * (90.0 + density * 4.5) + nFine * 3.2);
    float silk = smoothstep(0.10, 0.95, hair * 0.48 + nMicro * 0.52);

    // Subtle color streaks along the veins (silver-blue, warm taupe, soft sage)
    float colorBandA = valueNoise(vec2(bend * 11.0 + 2.3, sRad * 0.4));
    float colorBandB = valueNoise(vec2(bend * 14.0 + 7.1, sRad * 0.5));

    if (uLightMode > 0.5) {
      vec3 pureWhite = vec3(0.996, 0.996, 0.994);
      vec3 silverBlue = vec3(0.73, 0.78, 0.86);
      vec3 warmTaupe = vec3(0.81, 0.77, 0.71);
      vec3 softSage = vec3(0.75, 0.80, 0.75);

      vec3 veinTint = mix(silverBlue, warmTaupe, smoothstep(0.28, 0.72, colorBandA));
      veinTint = mix(veinTint, softSage, smoothstep(0.45, 0.82, colorBandB) * 0.45);

      // Keep 70%+ luminous white highlights with crisp dark-silver crease lines
      float highlight = pow(silk, 0.62);
      vec3 strandRgb = mix(veinTint, pureWhite, highlight);
      // Slight shadow along the sector fold crease for 3D depth
      float creaseShadow = smoothstep(0.0, 0.16, folded);
      strandRgb = mix(veinTint * 0.92, strandRgb, 0.35 + 0.65 * creaseShadow);

      // Clean white fade toward the bottom so hero text/CTAs sit on airy white
      float bottomWhiteFade = smoothstep(0.18, -0.45, vUv.y - 0.5);
      strandRgb = mix(strandRgb, pureWhite, bottomWhiteFade * 0.82);

      vec3 finalSilk = mix(pureWhite, strandRgb, clamp(uFade, 0.0, 1.0));
      fragColor = vec4(finalSilk, 1.0);
      return;
    } else {
      vec3 darkBase = vec3(0.03, 0.035, 0.05);
      vec3 silverStrand = mix(uColorPrimary, vec3(0.92, 0.94, 0.98), pow(silk, 1.2));
      vec3 finalDarkSilk = mix(darkBase, darkBase + silverStrand * (0.35 + 0.55 * silk), clamp(uFade, 0.0, 1.0));
      fragColor = vec4(finalDarkSilk, 1.0);
      return;
    }
  } else if (uMode == 1) {
    // 1: Chromatic Rays
    for (int ch = 0; ch < 3; ch++) {
      float shift = (float(ch) - 1.0) * disp;
      float ang = blendedAngle + shift * 0.45;
      float rayA = pow(0.5 + 0.5 * sin(ang * density + t * 1.4), 3.0);
      float rayB = pow(0.5 + 0.5 * cos(ang * (density * 1.5) - t * 0.9 + distField * 4.0), 4.0);
      float falloff = smoothstep(0.0, 0.85, distField);
      float energy = (rayA * 0.65 + rayB * 0.45) * falloff + edgeGlow * 0.7;
      if (ch == 0) colR = vec3(energy);
      if (ch == 1) colG = vec3(energy);
      if (ch == 2) colB = vec3(energy);
    }
  } else if (uMode == 2) {
    // 2: Liquid Caustics
    for (int ch = 0; ch < 3; ch++) {
      float shift = (float(ch) - 1.0) * disp;
      vec2 warpUv = iconUv * 4.5 + contourDir * (distField * 1.8) + vec2(shift, -shift);
      float n1 = fbm(warpUv + vec2(t * 0.35, -t * 0.28));
      float n2 = fbm(warpUv * 1.4 - vec2(t * 0.25, t * 0.4) + n1);
      float caustic = pow(1.0 - abs(sin((n1 + n2) * PI * 1.6)), 3.2);
      float ripple = 0.5 + 0.5 * sin(distField * density * 1.6 - t * 2.0 + n1 * 4.0);
      float energy = (caustic * 0.8 + ripple * 0.25) * halo + edgeGlow * 0.6;
      if (ch == 0) colR = vec3(energy);
      if (ch == 1) colG = vec3(energy);
      if (ch == 2) colB = vec3(energy);
    }
  } else {
    // 3: Aurora Mist
    for (int ch = 0; ch < 3; ch++) {
      float shift = (float(ch) - 1.0) * disp;
      vec2 mistUv = vec2(iconUv.x * 2.8 + shift, iconUv.y * 1.8 - t * 0.22);
      float curtain = fbm(mistUv + contourDir * 0.6);
      float ribbon = smoothstep(0.2, 0.88, curtain + 0.35 * sin(blendedAngle * (density * 0.4) + t * 0.9));
      float energy = ribbon * smoothstep(0.0, 0.9, distField) * 0.95 + edgeGlow * 0.45;
      if (ch == 0) colR = vec3(energy);
      if (ch == 1) colG = vec3(energy);
      if (ch == 2) colB = vec3(energy);
    }
  }

  vec3 channelWeights = vec3(colR.x, colG.y, colB.z);
  float lumMix = clamp(distField * 1.15, 0.0, 1.0);
  vec3 palette = mix(uColorSecondary, uColorPrimary, lumMix);
  palette = mix(palette, uColorAccent, edgeGlow * 0.75 + 0.2 * sin(blendedAngle * 2.0 + t));

  vec3 effectColor = palette * channelWeights * 1.25;
  // Subtle chromatic edge fringe
  effectColor += vec3(colR.x - colG.y, colG.y - colB.z, colB.z - colR.x) * (disp * 2.2);

  vec3 darkBg = vec3(0.028, 0.032, 0.058);
  vec3 lightBg = vec3(0.962, 0.966, 0.985);

  vec3 darkComposite = darkBg + effectColor + iconMask * mix(uColorPrimary, vec3(1.0), 0.72) * 0.42;
  vec3 lightComposite = lightBg - effectColor * 0.58 + effectColor * 0.22 - iconMask * (1.0 - uColorPrimary) * 0.32;

  vec3 finalRgb = mix(darkComposite, lightComposite, clamp(uLightMode, 0.0, 1.0));

  // Smooth fade-in reveal
  float fade = clamp(uFade, 0.0, 1.0);
  vec3 baseBg = mix(darkBg, lightBg, clamp(uLightMode, 0.0, 1.0));
  finalRgb = mix(baseBg, finalRgb, fade);

  fragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
`;

function resolveConfig(config = {}) {
  const modeId = config.mode && PRESET_CONFIGS[config.mode] ? config.mode : 'silk-strands';
  const base = PRESET_CONFIGS[modeId];
  return {
    ...base,
    ...config,
    mode: modeId,
    colors: {
      ...base.colors,
      ...(config.colors || {}),
    },
  };
}

function resolveIcon(iconId = 'starburst') {
  return ICON_DEFINITIONS[iconId] || ICON_DEFINITIONS.starburst;
}

/**
 * Generates exportable shader/component code in 4 target formats:
 * - `webgl-react`: Self-contained React component using <WebGLCanvas />
 * - `raw-glsl`: WebGL2 #version 300 es fragment shader with preset parameters
 * - `css-fade-card`: Pure CSS/HTML animated radial fade-in card
 * - `figma-wgsl`: WebGPU WGSL fragment shader for Figma / modern GPU pipelines
 */
export function exportShaderCode({ format, config = {}, iconId = 'starburst' }) {
  const resolved = resolveConfig(config);
  const icon = resolveIcon(iconId);
  const modeMeta = SHADER_MODES[resolved.mode];
  const [pr, pg, pb] = resolved.colors.primary;
  const [sr, sg, sb] = resolved.colors.secondary;
  const [ar, ag, ab] = resolved.colors.accent;

  switch (format) {
    case 'webgl-react': {
      return `import WebGLCanvas from '@/components/WebGLCanvas';
import { ICON_DEFINITIONS } from '@/lib/iconMask';

export default function LuminaBackdropCard() {
  return (
    <div className="relative h-80 w-full overflow-hidden rounded-2xl">
      <WebGLCanvas
        mode="${resolved.mode}"
        iconPath={ICON_DEFINITIONS.${icon.id}.path}
        speed={${resolved.speed}}
        scale={${resolved.scale}}
        dispersion={${resolved.dispersion}}
        rayDensity={${resolved.rayDensity}}
        fadeInMs={${resolved.fadeInMs}}
        lightMode={${Boolean(resolved.lightMode)}}
        className="h-full w-full"
      />
    </div>
  );
}
`;
    }

    case 'raw-glsl': {
      return `// LuminaGL Raw GLSL Export
// Mode: ${modeMeta.name} (${resolved.mode}, uMode = ${modeMeta.modeIndex})
// Icon: ${icon.name} (${icon.id})
// Preset: speed=${resolved.speed}, scale=${resolved.scale}, dispersion=${resolved.dispersion}, rayDensity=${resolved.rayDensity}, lightMode=${Boolean(resolved.lightMode)}

${FRAGMENT_SHADER_GLSL}`;
    }

    case 'css-fade-card': {
      const rgb = (c) => `${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}`;
      const bg = resolved.lightMode ? '#f5f6fb' : '#07080f';
      const fg = resolved.lightMode ? '#111827' : '#f8fafc';
      const durationSec = (Math.max(1.5, 4.5 / Math.max(resolved.speed, 0.25))).toFixed(2);
      return `<div class="luminagl-card">
  <svg class="luminagl-icon" viewBox="${icon.viewBox}" aria-hidden="true">
    <path d="${icon.path}" fill="currentColor" fill-rule="evenodd" />
  </svg>
</div>

<style>
  .luminagl-card {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 320px;
    border-radius: 20px;
    overflow: hidden;
    background: ${bg};
    color: ${fg};
    animation: luminagl-fade ${resolved.fadeInMs}ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
  .luminagl-card::before {
    content: "";
    position: absolute;
    inset: -30%;
    background:
      radial-gradient(circle at 50% 50%, rgba(${rgb(resolved.colors.primary)}, 0.55), transparent 55%),
      conic-gradient(from 0deg, rgba(${rgb(resolved.colors.secondary)}, 0.45), rgba(${rgb(resolved.colors.accent)}, 0.35), rgba(${rgb(resolved.colors.primary)}, 0.45));
    filter: blur(36px);
    animation: luminagl-spin ${durationSec}s linear infinite;
  }
  .luminagl-icon {
    position: relative;
    width: 72px;
    height: 72px;
    opacity: 0.9;
  }
  @keyframes luminagl-fade {
    from { opacity: 0; transform: scale(0.98); }
    to { opacity: 1; transform: scale(1); }
  }
  @keyframes luminagl-spin {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .luminagl-card::before { animation: none; }
  }
</style>
`;
    }

    case 'figma-wgsl': {
      return `// LuminaGL Figma WGSL Shader Export
// Mode: ${modeMeta.name} (${resolved.mode}) | Icon: ${icon.name} (${icon.id})

struct Uniforms {
  resolution: vec2<f32>,
  time: f32,
  fade: f32,
  mouse: vec2<f32>,
  dispersion: f32,
  speed: f32,
  scale: f32,
  rayDensity: f32,
  lightMode: f32,
  mode: i32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var uIconSampler: sampler;
@group(0) @binding(2) var uIconTex: texture_2d<f32>;

@fragment
fn fs_main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
  let primary = vec3<f32>(${pr.toFixed(3)}, ${pg.toFixed(3)}, ${pb.toFixed(3)});
  let secondary = vec3<f32>(${sr.toFixed(3)}, ${sg.toFixed(3)}, ${sb.toFixed(3)});
  let accent = vec3<f32>(${ar.toFixed(3)}, ${ag.toFixed(3)}, ${ab.toFixed(3)});

  let aspect = u.resolution.x / max(u.resolution.y, 1.0);
  var centered = vUv - vec2<f32>(0.5, 0.5);
  centered.x *= aspect;
  centered -= (u.mouse - vec2<f32>(0.5, 0.5)) * 0.16;
  centered /= max(u.scale, 0.15);
  let iconUv = clamp(vec2<f32>(centered.x + 0.5, 0.5 - centered.y), vec2<f32>(0.0), vec2<f32>(1.0));

  let iconSample = textureSample(uIconTex, uIconSampler, iconUv);
  let distField = iconSample.g;
  let angle = atan2(iconUv.y - 0.5, iconUv.x - 0.5);
  let t = u.time * ${resolved.speed.toFixed(2)};
  let wave = 0.5 + 0.5 * sin(angle * ${resolved.rayDensity.toFixed(1)} + distField * 8.0 - t * 1.5);

  let palette = mix(secondary, primary, distField);
  let glow = mix(palette, accent, wave * 0.45) * distField;
  let bg = mix(vec3<f32>(0.028, 0.032, 0.058), vec3<f32>(0.962, 0.966, 0.985), u.lightMode);
  let finalRgb = mix(bg, bg + glow, clamp(u.fade, 0.0, 1.0));
  return vec4<f32>(clamp(finalRgb, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;
    }

    default:
      throw new Error(
        `Unsupported export format "${format}". Expected one of: webgl-react, raw-glsl, css-fade-card, figma-wgsl.`
      );
  }
}
