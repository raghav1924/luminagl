"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  RotateCcw,
  Copy,
  Check,
  Sparkles,
  Sliders,
  Code2,
  Terminal,
  Wand2,
  Layers,
  ArrowUpRight,
  Activity,
} from "lucide-react";
import WebGLCanvas from "@/components/WebGLCanvas";
import WebGLCardShowcase from "@/components/WebGLCardShowcase";
import WebGLLearningGuide from "@/components/WebGLLearningGuide";
import {
  ICON_DEFINITIONS,
  ICON_LIST,
  extractSvgPathData,
} from "@/lib/iconMask";
import {
  FRAGMENT_SHADER_GLSL,
  PRESET_CONFIGS,
  SHADER_MODE_LIST,
  exportShaderCode,
} from "@/lib/webglEngine";
import { playRenderJoySound } from "@/lib/renderjoy/sound-engine";

const EXPORT_FORMATS = [
  { id: "webgl-react", label: "React WebGL2", ext: "jsx" },
  { id: "raw-glsl", label: "Raw GLSL", ext: "frag" },
  { id: "css-fade-card", label: "CSS Fade Card", ext: "html" },
  { id: "figma-wgsl", label: "Figma WGSL Shader", ext: "wgsl" },
];

const NAV_TABS = [
  { id: "hero-stage", label: "Hero Stage" },
  { id: "card-backdrops", label: "Card Backdrops" },
  { id: "learn-webgl", label: "Learn WebGL" },
  { id: "code-glsl", label: "Code & GLSL" },
];

function analyzeGlslLocally(source) {
  const uniforms = Array.from(
    new Set(
      (source.match(/uniform\s+\w+\s+(\w+)/g) || []).map((m) =>
        m.replace(/uniform\s+\w+\s+/, "")
      )
    )
  );
  const loopCount = (source.match(/\bfor\s*\(/g) || []).length;
  const textureCalls = (source.match(/\btexture\s*\(/g) || []).length;
  const cost =
    loopCount > 2 || textureCalls > 6
      ? "Medium-High"
      : loopCount > 0 || textureCalls > 2
      ? "Balanced (60fps)"
      : "Ultra-Light";
  return {
    uniforms,
    loopCount,
    textureCalls,
    gpuCost: cost,
    reducedMotionReady: true,
  };
}

export default function LuminaGLStudioPage() {
  // Light-first default: #FAFAFA light silk mode
  const [darkMode, setDarkMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeNav, setActiveNav] = useState("hero-stage");

  // FastAPI backend status
  const [apiStatus, setApiStatus] = useState("checking"); // "online" | "standby" | "checking"

  // Icon & custom SVG path state
  const [selectedIconId, setSelectedIconId] = useState("starburst");
  const [customSvgInput, setCustomSvgInput] = useState("");

  // Shader & uniform state
  const [mode, setMode] = useState("silk-strands");
  const [speed, setSpeed] = useState(PRESET_CONFIGS["silk-strands"].speed);
  const [scale, setScale] = useState(PRESET_CONFIGS["silk-strands"].scale);
  const [rayDensity, setRayDensity] = useState(
    PRESET_CONFIGS["silk-strands"].rayDensity
  );
  const [dispersion, setDispersion] = useState(
    PRESET_CONFIGS["silk-strands"].dispersion
  );
  const [fadeInMs, setFadeInMs] = useState(900);
  const [replayKey, setReplayKey] = useState(0);

  // Live GLSL inspector state
  const [glslSnippet, setGlslSnippet] = useState(() =>
    FRAGMENT_SHADER_GLSL.split("\n").slice(0, 38).join("\n")
  );
  const [glslReport, setGlslReport] = useState(() =>
    analyzeGlslLocally(FRAGMENT_SHADER_GLSL)
  );
  const [inspecting, setInspecting] = useState(false);

  // Code exporter state
  const [exportFormat, setExportFormat] = useState("webgl-react");
  const [copiedCode, setCopiedCode] = useState(false);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  // Poll FastAPI health once on mount
  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      try {
        const res = await fetch("http://localhost:8100/api/health", {
          signal: AbortSignal.timeout(1800),
        });
        if (!active) return;
        setApiStatus(res.ok ? "online" : "standby");
      } catch {
        if (active) setApiStatus("standby");
      }
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  // Resolved SVG path passed to both the emblem preview and <WebGLCanvas /> uIconTex
  const activeIconPath = useMemo(() => {
    if (customSvgInput.trim().length > 0) {
      return extractSvgPathData(customSvgInput);
    }
    return (
      ICON_DEFINITIONS[selectedIconId]?.path || ICON_DEFINITIONS.starburst.path
    );
  }, [selectedIconId, customSvgInput]);

  const lightMode = !darkMode;

  const exportedCode = useMemo(() => {
    return exportShaderCode({
      format: exportFormat,
      iconId: selectedIconId,
      config: {
        mode,
        speed,
        scale,
        dispersion,
        rayDensity,
        fadeInMs,
        lightMode,
      },
    });
  }, [
    exportFormat,
    selectedIconId,
    mode,
    speed,
    scale,
    dispersion,
    rayDensity,
    fadeInMs,
    lightMode,
  ]);

  const handleToggleTheme = () => {
    setDarkMode((prev) => !prev);
    playRenderJoySound("toggle", soundEnabled);
  };

  const handleSelectMode = (nextMode) => {
    const preset = PRESET_CONFIGS[nextMode];
    setMode(nextMode);
    if (preset) {
      setSpeed(preset.speed);
      setScale(preset.scale);
      setDispersion(preset.dispersion);
      setRayDensity(preset.rayDensity);
      setFadeInMs(preset.fadeInMs);
    }
    setReplayKey((k) => k + 1);
    playRenderJoySound("select", soundEnabled);
  };

  const handleSelectIcon = (iconId) => {
    setSelectedIconId(iconId);
    setCustomSvgInput("");
    playRenderJoySound("select", soundEnabled);
  };

  const handleReplayFadeIn = () => {
    setReplayKey((k) => k + 1);
    playRenderJoySound("replay", soundEnabled);
  };

  const handleApplyGuideRecipe = (recipe) => {
    setMode(recipe.mode);
    setDarkMode(!recipe.lightMode);
    setSpeed(recipe.params.speed);
    setScale(recipe.params.scale);
    setRayDensity(recipe.params.rayDensity);
    setDispersion(recipe.params.dispersion);
    setReplayKey((k) => k + 1);
    document.getElementById("hero-stage")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleInspectGlsl = async () => {
    setInspecting(true);
    playRenderJoySound("click", soundEnabled);
    try {
      const res = await fetch("http://localhost:8100/api/glsl/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: glslSnippet }),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const data = await res.json();
        setGlslReport({
          uniforms: data.uniforms || [],
          loopCount: data.loop_count ?? 0,
          textureCalls: data.texture_samples ?? 1,
          gpuCost: data.gpu_cost_estimate || "Balanced (60fps)",
          reducedMotionReady: data.reduced_motion_ready ?? true,
        });
        setInspecting(false);
        return;
      }
    } catch {
      // Fallback to local static analyzer when FastAPI is offline
    }
    setGlslReport(analyzeGlslLocally(glslSnippet));
    setInspecting(false);
  };

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportedCode);
      setCopiedCode(true);
      playRenderJoySound("copy", soundEnabled);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#09090B] transition-colors duration-300 dark:bg-[#09090B] dark:text-[#FAFAFA]">
      {/* Centered Floating Pill Navbar */}
      <header className="sticky top-4 z-50 mx-auto flex max-w-6xl justify-center px-4">
        <nav className="flex w-full max-w-4xl items-center justify-between gap-2 rounded-full border border-[#E4E4E7] bg-white/85 px-3 py-2 shadow-sm backdrop-blur-md dark:border-[#27272A] dark:bg-[#111114]/85">
          {/* Geometric LuminaGL SVG Logo */}
          <a
            href="#hero-stage"
            onClick={() => {
              setActiveNav("hero-stage");
              playRenderJoySound("click", soundEnabled);
            }}
            className="flex items-center gap-2 pl-1.5"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="6"
                className="fill-[#09090B] dark:fill-[#FAFAFA]"
              />
              <path
                d="M12 5.2L13.7 10.1L18.8 12L13.7 13.9L12 18.8L10.3 13.9L5.2 12L10.3 10.1Z"
                className="fill-[#2563EB] dark:fill-[#3B82F6]"
              />
            </svg>
            <span className="text-sm font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              LuminaGL
            </span>
          </a>

          {/* Nav Tabs */}
          <div className="hidden items-center gap-1 md:flex">
            {NAV_TABS.map((tab) => (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                onClick={() => {
                  setActiveNav(tab.id);
                  playRenderJoySound("tab", soundEnabled);
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeNav === tab.id
                    ? "bg-[#F4F4F5] text-[#09090B] dark:bg-[#18181B] dark:text-[#FAFAFA]"
                    : "text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                }`}
              >
                {tab.label}
              </a>
            ))}
          </div>

          {/* Right Controls: FastAPI status + RenderJoy sound + Sun/Moon toggle */}
          <div className="flex items-center gap-1.5">
            <div
              title={
                apiStatus === "online"
                  ? "FastAPI Shader API Online (port 8100)"
                  : "FastAPI Standby — Client Engine Active"
              }
              className="hidden items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-1 text-[11px] font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#A1A1AA] sm:inline-flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiStatus === "online"
                    ? "bg-emerald-500"
                    : apiStatus === "checking"
                    ? "bg-amber-400"
                    : "bg-[#A1A1AA]"
                }`}
              />
              <span>FastAPI</span>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                playRenderJoySound("toggle", next);
              }}
              title={soundEnabled ? "Mute RenderJoy UI audio" : "Enable RenderJoy UI audio"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                soundEnabled
                  ? "border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB] dark:border-[#3B82F6]/30 dark:text-[#60A5FA]"
                  : "border-[#E4E4E7] bg-white text-[#71717A] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#A1A1AA]"
              }`}
              aria-label="Toggle RenderJoy Sound"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              title={darkMode ? "Switch to Light Silk Mode" : "Switch to Dark Chromatic Mode"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#09090B] transition-colors hover:border-[#2563EB] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
              aria-label="Toggle Light/Dark Mode"
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-[#2563EB]" />
              )}
            </button>
          </div>
        </nav>
      </header>

      {/* HERO BACKDROP STAGE */}
      <section
        id="hero-stage"
        className="relative mx-auto mt-6 max-w-6xl px-4 sm:px-6 lg:px-8"
      >
        <div className="relative overflow-hidden rounded-3xl border border-[#E4E4E7] bg-white shadow-sm dark:border-[#27272A] dark:bg-[#09090B]">
          {/* Full-Bleed Live WebGL2 Canvas */}
          <div className="relative min-h-[540px] w-full">
            <WebGLCanvas
              mode={mode}
              iconPath={activeIconPath}
              speed={speed}
              scale={scale}
              rayDensity={rayDensity}
              dispersion={dispersion}
              fadeInMs={fadeInMs}
              lightMode={lightMode}
              replayKey={replayKey}
              className="absolute inset-0 h-full w-full"
            />

            {/* Subtle Planes-style edge readability scrim */}
            <div
              className={`pointer-events-none absolute inset-0 ${
                lightMode
                  ? "bg-gradient-to-b from-white/15 via-transparent to-white/45"
                  : "bg-gradient-to-b from-[#09090B]/20 via-transparent to-[#09090B]/55"
              }`}
            />

            {/* Hero Overlay Content */}
            <div className="relative z-10 flex min-h-[540px] flex-col justify-between p-6 sm:p-10">
              {/* Top Row: Mode Pills + Replay Fade-In */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white/85 p-1 backdrop-blur-md dark:border-[#27272A] dark:bg-[#111114]/85">
                  {SHADER_MODE_LIST.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectMode(m.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        mode === m.id
                          ? "bg-[#2563EB] text-white"
                          : "text-[#52525B] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleReplayFadeIn}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/90 px-4 py-1.5 text-xs font-medium text-[#09090B] shadow-sm backdrop-blur-md transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#27272A] dark:bg-[#111114]/90 dark:text-[#FAFAFA]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Replay Fade-In ({fadeInMs}ms)</span>
                </button>
              </div>

              {/* Center Sculpted Chrome Emblem + Title */}
              <div className="my-8 flex flex-col items-center text-center">
                {/* Floating 3D Liquid-Chrome Icon Emblem */}
                <div className="mb-5 flex h-20 w-20 items-center justify-center drop-shadow-[0_14px_24px_rgba(9,9,11,0.24)]">
                  <svg viewBox="0 0 24 24" className="h-16 w-16" aria-hidden="true">
                    <defs>
                      <linearGradient id="chromeEmblem" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#09090b" />
                        <stop offset="35%" stopColor="#d4d4d8" />
                        <stop offset="55%" stopColor="#18181b" />
                        <stop offset="80%" stopColor="#71717a" />
                        <stop offset="100%" stopColor="#09090b" />
                      </linearGradient>
                    </defs>
                    <path d={activeIconPath} fill="url(#chromeEmblem)" />
                  </svg>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white/85 px-3 py-1 text-[11px] font-medium text-[#52525B] backdrop-blur-md dark:border-[#27272A] dark:bg-[#111114]/85 dark:text-[#A1A1AA]">
                  <Sparkles className="h-3 w-3 text-[#2563EB]" />
                  <span>
                    {lightMode
                      ? "Light Silk Strand Mode (#FAFAFA)"
                      : "Dark Chromatic Dispersion Mode (#09090B)"}
                  </span>
                </div>

                <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA] sm:text-5xl">
                  Icon-Driven WebGL2 Shader Studio
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                  Pick any geometric icon or paste any SVG{" "}
                  <code className="font-mono text-[#2563EB]">d=&quot;...&quot;</code>{" "}
                  path. LuminaGL rasterizes it into a live{" "}
                  <code className="font-mono text-[#2563EB]">uIconTex</code>{" "}
                  distance field so light rays and silk strands radiate directly
                  from your shape.
                </p>
              </div>

              {/* Bottom Icon Selector + Custom SVG Path Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-[#E4E4E7] bg-white/90 p-3.5 backdrop-blur-md dark:border-[#27272A] dark:bg-[#111114]/90 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                    Icon Field:
                  </span>
                  {ICON_LIST.map((icon) => {
                    const active =
                      selectedIconId === icon.id && !customSvgInput.trim();
                    return (
                      <button
                        key={icon.id}
                        type="button"
                        onClick={() => handleSelectIcon(icon.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                          active
                            ? "border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB] dark:border-[#3B82F6] dark:text-[#60A5FA]"
                            : "border-[#E4E4E7] bg-white text-[#09090B] hover:border-[#D4D4D8] dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#FAFAFA]"
                        }`}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-3.5 w-3.5"
                          fill="currentColor"
                        >
                          <path d={icon.path} />
                        </svg>
                        <span>{icon.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom SVG Path Input */}
                <div className="flex flex-1 items-center gap-2 lg:max-w-sm">
                  <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <input
                    type="text"
                    value={customSvgInput}
                    onChange={(e) => setCustomSvgInput(e.target.value)}
                    placeholder='Paste custom SVG d="M12 2L..." path'
                    className="w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1.5 font-mono text-xs text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#2563EB] focus:outline-none dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Uniform Sliders + Editable GLSL Inspector */}
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Uniform Controls */}
          <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 dark:border-[#27272A] dark:bg-[#111114] lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Live Shader Uniforms
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#71717A]">
                60fps GPU
              </span>
            </div>

            <div className="mt-5 space-y-4">
              {[
                {
                  label: "Speed (uSpeed)",
                  value: speed,
                  min: 0.1,
                  max: 2.5,
                  step: 0.05,
                  setter: setSpeed,
                  unit: "×",
                },
                {
                  label: "Scale (uScale)",
                  value: scale,
                  min: 0.5,
                  max: 2.0,
                  step: 0.05,
                  setter: setScale,
                  unit: "×",
                },
                {
                  label: "Ray Density (uRayDensity)",
                  value: rayDensity,
                  min: 2,
                  max: 24,
                  step: 1,
                  setter: setRayDensity,
                  unit: "",
                },
                {
                  label: "Dispersion (uDispersion)",
                  value: dispersion,
                  min: 0,
                  max: 1.5,
                  step: 0.05,
                  setter: setDispersion,
                  unit: " rad",
                },
                {
                  label: "Fade-In Duration (fadeInMs)",
                  value: fadeInMs,
                  min: 200,
                  max: 2500,
                  step: 50,
                  setter: setFadeInMs,
                  unit: " ms",
                },
              ].map((ctrl) => (
                <div key={ctrl.label}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      {ctrl.label}
                    </span>
                    <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {ctrl.value}
                      {ctrl.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={ctrl.value}
                    onChange={(e) => ctrl.setter(Number(e.target.value))}
                    className="lumina-slider w-full"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Live Editable GLSL Uniform/Code Inspector */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-white p-6 dark:border-[#27272A] dark:bg-[#111114] lg:col-span-7">
            <div>
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4 dark:border-[#27272A]">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-[#2563EB]" />
                  <h2 className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    Editable GLSL Uniform &amp; Shader Inspector
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleInspectGlsl}
                  disabled={inspecting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50 dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#3B82F6] dark:hover:text-white"
                >
                  <Activity className="h-3.5 w-3.5" />
                  <span>{inspecting ? "Analyzing..." : "Inspect GLSL"}</span>
                </button>
              </div>

              <textarea
                value={glslSnippet}
                onChange={(e) => setGlslSnippet(e.target.value)}
                rows={9}
                spellCheck={false}
                className="mt-4 w-full rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 font-mono text-xs leading-relaxed text-[#09090B] focus:border-[#2563EB] focus:outline-none dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#E4E4E7]"
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-3 text-xs dark:border-[#27272A] dark:bg-[#09090B]">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
                  Uniforms Found
                </div>
                <div className="mt-0.5 font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {glslReport.uniforms.length} bindings
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
                  GPU Cost
                </div>
                <div className="mt-0.5 font-mono font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                  {glslReport.gpuCost}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
                  Reduced Motion
                </div>
                <div className="mt-0.5 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {glslReport.reducedMotionReady ? "Supported" : "Check"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CARD BACKDROPS SECTION */}
      <WebGLCardShowcase
        iconPath={activeIconPath}
        lightMode={lightMode}
        soundEnabled={soundEnabled}
      />

      {/* INTERACTIVE LEARNING GUIDE */}
      <WebGLLearningGuide
        soundEnabled={soundEnabled}
        onApplyRecipe={handleApplyGuideRecipe}
      />

      {/* MULTI-FORMAT CODE EXPORTER */}
      <section
        id="code-glsl"
        className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
      >
        <div className="rounded-3xl border border-[#E4E4E7] bg-white p-6 sm:p-8 dark:border-[#27272A] dark:bg-[#111114]">
          <div className="flex flex-col gap-4 border-b border-[#E4E4E7] pb-6 dark:border-[#27272A] md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-1 text-xs font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#A1A1AA]">
                <Code2 className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Multi-Format Code Exporter</span>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA] sm:text-3xl">
                Export your configured shader anywhere
              </h2>
              <p className="mt-1.5 text-sm text-[#71717A] dark:text-[#A1A1AA]">
                Synced live with your active icon ({selectedIconId}), mode (
                {mode}), uniform sliders, and{" "}
                {lightMode ? "Light Silk" : "Dark Chromatic"} palette.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-1 dark:border-[#27272A] dark:bg-[#09090B]">
                {EXPORT_FORMATS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => {
                      setExportFormat(fmt.id);
                      playRenderJoySound("tab", soundEnabled);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      exportFormat === fmt.id
                        ? "bg-[#2563EB] text-white"
                        : "text-[#71717A] hover:text-[#09090B] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA]"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyExport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#09090B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#3B82F6] dark:hover:text-white"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <pre className="mt-6 max-h-[420px] overflow-auto rounded-2xl border border-[#E4E4E7] bg-[#FAFAFA] p-5 font-mono text-xs leading-relaxed text-[#09090B] dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#E4E4E7]">
            <code>{exportedCode}</code>
          </pre>
        </div>
      </section>

      {/* PLANES-STYLE 6-COLUMN FOOTER + GIANT METALLIC SVG WORDMARK */}
      <footer className="border-t border-[#E4E4E7] bg-white pt-16 dark:border-[#27272A] dark:bg-[#09090B]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-8 pb-14 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Shader Modes
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li>
                  <a href="#hero-stage" className="hover:text-[#2563EB]">
                    Silk Strands
                  </a>
                </li>
                <li>
                  <a href="#hero-stage" className="hover:text-[#2563EB]">
                    Chromatic Rays
                  </a>
                </li>
                <li>
                  <a href="#hero-stage" className="hover:text-[#2563EB]">
                    Liquid Caustics
                  </a>
                </li>
                <li>
                  <a href="#hero-stage" className="hover:text-[#2563EB]">
                    Aurora Mist
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Icon Fields
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li>Starburst SDF</li>
                <li>Prism Contour</li>
                <li>Chevron Stack</li>
                <li>Custom SVG Path</li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Surfaces
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li>
                  <a href="#hero-stage" className="hover:text-[#2563EB]">
                    Hero Stage
                  </a>
                </li>
                <li>
                  <a href="#card-backdrops" className="hover:text-[#2563EB]">
                    Pricing Cards
                  </a>
                </li>
                <li>
                  <a href="#card-backdrops" className="hover:text-[#2563EB]">
                    AI Agent Cards
                  </a>
                </li>
                <li>
                  <a href="#card-backdrops" className="hover:text-[#2563EB]">
                    Telemetry Cards
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Learn GLSL
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li>
                  <a href="#learn-webgl" className="hover:text-[#2563EB]">
                    WebGL2 Pipeline
                  </a>
                </li>
                <li>
                  <a href="#learn-webgl" className="hover:text-[#2563EB]">
                    Uniform Reference
                  </a>
                </li>
                <li>
                  <a href="#learn-webgl" className="hover:text-[#2563EB]">
                    Background Recipes
                  </a>
                </li>
                <li>
                  <a href="#learn-webgl" className="hover:text-[#2563EB]">
                    2D Fallback
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Exporters
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li>
                  <a href="#code-glsl" className="hover:text-[#2563EB]">
                    React WebGL2
                  </a>
                </li>
                <li>
                  <a href="#code-glsl" className="hover:text-[#2563EB]">
                    Raw GLSL 300 es
                  </a>
                </li>
                <li>
                  <a href="#code-glsl" className="hover:text-[#2563EB]">
                    CSS Fade Card
                  </a>
                </li>
                <li>
                  <a href="#code-glsl" className="hover:text-[#2563EB]">
                    Figma WGSL
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA]">
                Architecture
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#71717A] dark:text-[#A1A1AA]">
                <li className="flex items-center gap-1">
                  <Layers className="h-3 w-3 text-[#2563EB]" />
                  <span>Pure JavaScript</span>
                </li>
                <li className="flex items-center gap-1">
                  <ArrowUpRight className="h-3 w-3 text-[#2563EB]" />
                  <span>FastAPI + Next.js</span>
                </li>
                <li>RenderJoy WebAudio</li>
                <li>RenderJet 3D Tilt</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-2 border-t border-[#E4E4E7] py-6 text-xs text-[#71717A] dark:border-[#27272A] dark:text-[#A1A1AA] sm:flex-row">
            <span>LuminaGL — Icon-Driven WebGL2 Shader Studio</span>
            <span className="font-mono">MIT License · Light &amp; Dark Dual Theme</span>
          </div>

          {/* Giant Metallic LUMINAGL SVG Wordmark */}
          <div className="overflow-hidden pt-4 pb-6">
            <svg
              viewBox="0 0 1200 180"
              className="w-full select-none"
              role="img"
              aria-label="LUMINAGL"
            >
              <defs>
                <linearGradient
                  id="lumina-metal-light"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#09090B" stopOpacity="0.14" />
                  <stop offset="45%" stopColor="#2563EB" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#09090B" stopOpacity="0.08" />
                </linearGradient>
                <linearGradient
                  id="lumina-metal-dark"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#FAFAFA" stopOpacity="0.18" />
                  <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#FAFAFA" stopOpacity="0.08" />
                </linearGradient>
              </defs>
              <text
                x="50%"
                y="148"
                textAnchor="middle"
                fontWeight="800"
                fontSize="162"
                letterSpacing="-6"
                fill={
                  darkMode
                    ? "url(#lumina-metal-dark)"
                    : "url(#lumina-metal-light)"
                }
                style={{ fontFamily: "var(--font-sans), system-ui, sans-serif" }}
              >
                LUMINAGL
              </text>
            </svg>
          </div>
        </div>
      </footer>
    </div>
  );
}
