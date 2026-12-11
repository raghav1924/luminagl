"use client";

import { useState } from "react";
import {
  BookOpen,
  Cpu,
  Sliders,
  Sparkles,
  Play,
  Code2,
  Layers,
  Eye,
  Gauge,
} from "lucide-react";
import { playRenderJoySound } from "@/lib/renderjoy/sound-engine";

const PIPELINE_STEPS = [
  {
    id: "context",
    step: "01",
    title: "Acquire WebGL2 Context",
    summary:
      "Attach a ref to a full-bleed <canvas> and request a WebGL2 context with alpha & antialias disabled for maximum fill-rate.",
    code: `const canvas = canvasRef.current;
const gl = canvas.getContext("webgl2", {
  alpha: false,
  antialias: false,
  powerPreference: "high-performance",
});
if (!gl) return init2DFallback(canvas);`,
    tip: "Always provide a 2D canvas fallback so older browsers or headless environments never render a blank box.",
  },
  {
    id: "compile",
    step: "02",
    title: "Compile #version 300 es Shaders",
    summary:
      "Draw a single full-screen triangle (3 vertices via gl_VertexID—no vertex buffer needed) and run your fragment shader per pixel.",
    code: `// Vertex shader: full-screen triangle in 1 draw call
#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,
    tip: "Using gl_VertexID avoids allocating a VBO/IBO and eliminates diagonal seam artifacts of 2-triangle quads.",
  },
  {
    id: "texture",
    step: "03",
    title: "Upload SVG Icon Field (uIconTex)",
    summary:
      "Rasterize any SVG path onto an offscreen 256×256 2D canvas, compute its Euclidean Distance Transform, and upload it as an RGBA8 texture.",
    code: `const rgba = rasterizeIconToDistanceTexture(iconPath, 256);
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_2D, iconTex);
gl.texImage2D(
  gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0,
  gl.RGBA, gl.UNSIGNED_BYTE, rgba
);
gl.uniform1i(uIconTexLoc, 0);`,
    tip: "Channel R stores the crisp icon mask, G stores the normalized SDF distance, and BA store the contour gradient normal.",
  },
  {
    id: "fade",
    step: "04",
    title: "Smooth Fade-In & Uniform Loop",
    summary:
      "Animate uFade from 0.0 → 1.0 over fadeInMs using cubic ease-out, then stream uTime and damped uMouse parallax every frame.",
    code: `const elapsed = performance.now() - fadeStart;
const raw = Math.min(1, elapsed / fadeInMs);
const uFade = 1 - Math.pow(1 - raw, 3); // cubic ease-out

gl.uniform1f(locs.uTime, t * 0.001);
gl.uniform1f(locs.uFade, uFade);
gl.uniform2f(locs.uMouse, smoothMouse.x, smoothMouse.y);
gl.drawArrays(gl.TRIANGLES, 0, 3);`,
    tip: "Damping pointer coordinates (lerp 0.08 per frame) makes light rays glide like physical glass instead of jittering.",
  },
  {
    id: "perf",
    step: "05",
    title: "Off-Screen Pause & Reduced Motion",
    summary:
      "Use IntersectionObserver to pause requestAnimationFrame when scrolled out of view, and respect prefers-reduced-motion.",
    code: `const observer = new IntersectionObserver(([entry]) => {
  isVisible = entry.isIntersecting;
  if (isVisible && !rafId) rafId = requestAnimationFrame(render);
}, { threshold: 0.05 });
observer.observe(canvas);`,
    tip: "Clamping devicePixelRatio to Math.min(window.devicePixelRatio, 2) cuts fragment work by up to 55% on 3x mobile displays.",
  },
];

const UNIFORM_GUIDE = [
  {
    name: "uSpeed",
    type: "float",
    range: "0.1 → 3.0",
    controls: "Animation velocity of FBM noise, wave phase, and ray drift.",
    glsl: "float t = uTime * uSpeed;",
  },
  {
    name: "uScale",
    type: "float",
    range: "0.4 → 2.5",
    controls: "Spatial zoom of the icon distance field and noise octaves.",
    glsl: "vec2 uv = (vUv - 0.5) / uScale + 0.5;",
  },
  {
    name: "uRayDensity",
    type: "float",
    range: "2.0 → 18.0",
    controls: "Angular frequency of volumetric rays radiating from icon edges.",
    glsl: "float rays = sin(angle * uRayDensity + t) * 0.5 + 0.5;",
  },
  {
    name: "uDispersion",
    type: "float",
    range: "0.0 → 1.5",
    controls: "RGB spectral channel offset (chromatic aberration along normals).",
    glsl: "vec3 col = vec3(sampleField(uv + n * d), sampleField(uv), sampleField(uv - n * d));",
  },
  {
    name: "uFade",
    type: "float",
    range: "0.0 → 1.0",
    controls: "Master entrance opacity & radial reveal driven by fadeInMs.",
    glsl: "fragColor = vec4(mix(bgColor, finalColor, uFade), 1.0);",
  },
  {
    name: "uLightMode",
    type: "float",
    range: "0.0 | 1.0",
    controls: "Switches between Light Silk (#FAFAFA) and Dark Obsidian (#09090B).",
    glsl: "vec3 base = mix(vec3(0.035), vec3(0.98), uLightMode);",
  },
];

const BACKGROUND_RECIPES = [
  {
    id: "silk-strands",
    title: "Silk Strands",
    badge: "Light-First Default",
    mode: "silk-strands",
    lightMode: true,
    params: { speed: 0.75, scale: 1.05, rayDensity: 8, dispersion: 0.45 },
    math: "Domain-warped 2-octave FBM + contour normal curl",
    description:
      "Traces flow lines tangent to the icon's gradient normal (vec2(-n.y, n.x)), creating luminous silver-blue silk ribbons on #FAFAFA.",
  },
  {
    id: "chromatic-rays",
    title: "Chromatic Rays",
    badge: "Dark Dispersion",
    mode: "chromatic-rays",
    lightMode: false,
    params: { speed: 1.0, scale: 1.0, rayDensity: 12, dispersion: 1.05 },
    math: "Polar angle radial marching + RGB phase offset",
    description:
      "Casts volumetric shafts outward from the icon SDF silhouette and splits R/G/B wavelengths using uDispersion for prismatic glass.",
  },
  {
    id: "liquid-caustics",
    title: "Liquid Caustics",
    badge: "Refractive Field",
    mode: "liquid-caustics",
    lightMode: true,
    params: { speed: 1.15, scale: 1.2, rayDensity: 10, dispersion: 0.7 },
    math: "Voronoi-style ridge interference + Snell refraction",
    description:
      "Interferes dual sine-ridge waves bent by the icon's distance field so bright caustic filaments pool around sharp icon corners.",
  },
  {
    id: "aurora-mist",
    title: "Aurora Mist",
    badge: "Ambient Glow",
    mode: "aurora-mist",
    lightMode: false,
    params: { speed: 0.6, scale: 0.9, rayDensity: 6, dispersion: 0.85 },
    math: "Layered vertical curtains + soft exponential SDF halo",
    description:
      "Blends low-frequency undulating curtains with an exponential falloff from uIconTex.g, ideal behind SaaS telemetry & AI cards.",
  },
  {
    id: "icon-sdf",
    title: "Icon SDF Contour",
    badge: "Core Technique",
    mode: "chromatic-rays",
    lightMode: false,
    params: { speed: 0.5, scale: 1.35, rayDensity: 14, dispersion: 0.9 },
    math: "2D Euclidean Distance Transform (Felzenszwalb O(n))",
    description:
      "Converts any SVG d=\"...\" path into a smooth signed-like distance texture so shaders react to geometry instead of blind screen UVs.",
  },
];

export default function WebGLLearningGuide({
  soundEnabled = true,
  onApplyRecipe,
}) {
  const [activeTab, setActiveTab] = useState("pipeline");
  const [activeStep, setActiveStep] = useState(0);
  const [selectedUniform, setSelectedUniform] = useState(0);

  const currentStep = PIPELINE_STEPS[activeStep];
  const currentUniform = UNIFORM_GUIDE[selectedUniform];

  const handleTab = (tab) => {
    setActiveTab(tab);
    playRenderJoySound("tab", soundEnabled);
  };

  return (
    <section
      id="learn-webgl"
      className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
    >
      {/* Section Header */}
      <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-3 py-1 text-xs font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#111114] dark:text-[#A1A1AA]">
            <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Interactive WebGL2 &amp; GLSL Guide</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA] sm:text-4xl">
            How LuminaGL works under the hood
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
            Understand the full WebGL2 <code className="text-[#2563EB]">&lt;canvas&gt;</code>{" "}
            lifecycle, which GLSL uniforms to tune, and how mathematical fields
            create Silk Strands, Chromatic Rays, Caustics, and Aurora Mist.
          </p>
        </div>

        {/* Guide Sub-Navigation */}
        <div className="inline-flex rounded-xl border border-[#E4E4E7] bg-white p-1 dark:border-[#27272A] dark:bg-[#111114]">
          {[
            { id: "pipeline", label: "Use <canvas>", icon: Cpu },
            { id: "uniforms", label: "Edit Uniforms", icon: Sliders },
            { id: "recipes", label: "5 Background Recipes", icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: How to use WebGL2 <canvas> */}
      {activeTab === "pipeline" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-2.5 lg:col-span-5">
            {PIPELINE_STEPS.map((item, idx) => {
              const isActive = idx === activeStep;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveStep(idx);
                    playRenderJoySound("select", soundEnabled);
                  }}
                  className={`group flex items-start gap-3.5 rounded-xl border p-4 text-left transition-all ${
                    isActive
                      ? "border-[#2563EB] bg-white shadow-sm dark:border-[#3B82F6] dark:bg-[#111114]"
                      : "border-[#E4E4E7] bg-white/60 hover:border-[#D4D4D8] hover:bg-white dark:border-[#27272A] dark:bg-[#111114]/60 dark:hover:border-[#3F3F46] dark:hover:bg-[#111114]"
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold ${
                      isActive
                        ? "bg-[#2563EB] text-white"
                        : "bg-[#F4F4F5] text-[#71717A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
                    }`}
                  >
                    {item.step}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {item.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                      {item.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-6 dark:border-[#27272A] dark:bg-[#111114] lg:col-span-7">
            <div>
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[#2563EB]" />
                  <span className="font-mono text-xs font-medium text-[#09090B] dark:text-[#FAFAFA]">
                    Step {currentStep.step} — {currentStep.title}
                  </span>
                </div>
                <span className="rounded-md bg-[#F4F4F5] px-2 py-0.5 font-mono text-[11px] text-[#71717A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                  WebGL2 / ES 3.00
                </span>
              </div>

              <pre className="mt-4 overflow-x-auto rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 font-mono text-xs leading-relaxed text-[#09090B] dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#E4E4E7]">
                <code>{currentStep.code}</code>
              </pre>
            </div>

            <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#2563EB]/20 bg-[#2563EB]/5 p-4 dark:border-[#3B82F6]/25 dark:bg-[#3B82F6]/10">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#60A5FA]" />
              <div className="text-xs leading-relaxed text-[#09090B] dark:text-[#E4E4E7]">
                <span className="font-semibold">Production Tip: </span>
                {currentStep.tip}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: What to edit (Uniforms & GLSL) */}
      {activeTab === "uniforms" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
            {UNIFORM_GUIDE.map((u, idx) => {
              const active = idx === selectedUniform;
              return (
                <button
                  key={u.name}
                  type="button"
                  onClick={() => {
                    setSelectedUniform(idx);
                    playRenderJoySound("select", soundEnabled);
                  }}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    active
                      ? "border-[#2563EB] bg-white shadow-sm dark:border-[#3B82F6] dark:bg-[#111114]"
                      : "border-[#E4E4E7] bg-white/70 hover:bg-white dark:border-[#27272A] dark:bg-[#111114]/70 dark:hover:bg-[#111114]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      {u.name}
                    </span>
                    <span className="rounded bg-[#F4F4F5] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                      {u.type}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                    {u.controls}
                  </p>
                  <div className="mt-2.5 font-mono text-[11px] text-[#09090B] dark:text-[#D4D4D8]">
                    Range: {u.range}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-6 dark:border-[#27272A] dark:bg-[#111114] lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#71717A] dark:text-[#A1A1AA]">
                <Sliders className="h-4 w-4 text-[#2563EB]" />
                <span>GLSL Edit Target</span>
              </div>
              <h3 className="mt-2 font-mono text-xl font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                uniform {currentUniform.type} {currentUniform.name};
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                {currentUniform.controls}
              </p>

              <div className="mt-5 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 dark:border-[#27272A] dark:bg-[#09090B]">
                <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                  Fragment Shader Line
                </div>
                <code className="block overflow-x-auto font-mono text-xs text-[#2563EB] dark:text-[#60A5FA]">
                  {currentUniform.glsl}
                </code>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#E4E4E7] pt-4 text-xs dark:border-[#27272A]">
              <div className="flex items-center gap-2 text-[#71717A] dark:text-[#A1A1AA]">
                <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Live hot-reloads in Hero</span>
              </div>
              <div className="flex items-center gap-2 text-[#71717A] dark:text-[#A1A1AA]">
                <Gauge className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Zero shader recompile</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: How to make different backgrounds */}
      {activeTab === "recipes" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {BACKGROUND_RECIPES.map((recipe) => (
            <div
              key={recipe.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-5 transition-all hover:border-[#2563EB]/50 dark:border-[#27272A] dark:bg-[#111114] dark:hover:border-[#3B82F6]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {recipe.title}
                  </h3>
                  <span className="rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-0.5 text-[11px] font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]">
                    {recipe.badge}
                  </span>
                </div>

                <div className="mt-2.5 rounded-lg bg-[#FAFAFA] px-3 py-2 font-mono text-[11px] text-[#2563EB] dark:bg-[#09090B] dark:text-[#60A5FA]">
                  {recipe.math}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                  {recipe.description}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#E4E4E7] pt-3.5 dark:border-[#27272A]">
                <span className="font-mono text-[11px] text-[#71717A] dark:text-[#A1A1AA]">
                  {recipe.lightMode ? "Light Canvas" : "Dark Canvas"}
                </span>
                {onApplyRecipe && (
                  <button
                    type="button"
                    onClick={() => {
                      playRenderJoySound("replay", soundEnabled);
                      onApplyRecipe(recipe);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#3B82F6] dark:hover:text-white"
                  >
                    <Play className="h-3 w-3" />
                    <span>Load in Stage</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
