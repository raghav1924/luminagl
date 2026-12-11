"use client";

import { useState } from "react";
import {
  Sparkles,
  Check,
  Cpu,
  Activity,
  RotateCcw,
  ArrowUpRight,
  Zap,
} from "lucide-react";
import WebGLCanvas from "@/components/WebGLCanvas";
import { ICON_DEFINITIONS } from "@/lib/iconMask";
import { playRenderJoySound } from "@/lib/renderjoy/sound-engine";

function TiltWebGLCard({
  title,
  subtitle,
  badge,
  mode,
  iconPath,
  lightMode,
  fadeInMs = 950,
  replayKey,
  soundEnabled,
  children,
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, mx: 50, my: 50, hover: false });

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - y) * 9;
    const ry = (x - 0.5) * 9;
    setTilt({
      rx,
      ry,
      mx: x * 100,
      my: y * 100,
      hover: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, mx: 50, my: 50, hover: false });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onMouseEnter={() => playRenderJoySound("hover", soundEnabled)}
      style={{
        transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${
          tilt.hover ? 1.012 : 1
        })`,
        transition: tilt.hover
          ? "transform 0.1s ease-out"
          : "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="group relative overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white shadow-sm dark:border-[#27272A] dark:bg-[#111114]"
    >
      {/* Live WebGL2 Background Layer */}
      <div className="pointer-events-none absolute inset-0">
        <WebGLCanvas
          mode={mode}
          iconPath={iconPath}
          lightMode={lightMode}
          fadeInMs={fadeInMs}
          replayKey={replayKey}
          scale={1.08}
          speed={0.85}
          className="h-full w-full"
        />
      </div>

      {/* Glassmorphic Contrast Overlay for WCAG AA readability */}
      <div
        className={`pointer-events-none absolute inset-0 transition-colors duration-300 ${
          lightMode
            ? "bg-gradient-to-b from-white/75 via-white/82 to-white/92 backdrop-blur-[2px]"
            : "bg-gradient-to-b from-[#09090B]/55 via-[#09090B]/70 to-[#09090B]/88 backdrop-blur-[2px]"
        }`}
      />

      {/* RenderJet Specular Pointer Sheen */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(360px circle at ${tilt.mx}% ${tilt.my}%, ${
            lightMode ? "rgba(37, 99, 235, 0.12)" : "rgba(255, 255, 255, 0.14)"
          }, transparent 60%)`,
        }}
      />

      {/* Foreground Card Content */}
      <div className="relative z-10 flex h-full flex-col justify-between p-6">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white/85 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#09090B] backdrop-blur-sm dark:border-[#27272A] dark:bg-[#18181B]/85 dark:text-[#FAFAFA]">
              {badge}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] dark:text-[#A1A1AA]">
              {mode}
            </span>
          </div>
          <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            {title}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
            {subtitle}
          </p>
        </div>

        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export default function WebGLCardShowcase({
  iconPath = ICON_DEFINITIONS.starburst.path,
  lightMode = true,
  soundEnabled = true,
}) {
  const [cardReplayKey, setCardReplayKey] = useState(0);

  const handleReplayCards = () => {
    setCardReplayKey((k) => k + 1);
    playRenderJoySound("replay", soundEnabled);
  };

  return (
    <section
      id="card-backdrops"
      className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
    >
      {/* Header */}
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-3 py-1 text-xs font-medium text-[#71717A] dark:border-[#27272A] dark:bg-[#111114] dark:text-[#A1A1AA]">
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Multi-Surface WebGL2 Backdrops</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#09090B] dark:text-[#FAFAFA] sm:text-4xl">
            Drop-in shaders behind any UI card
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
            Each card below mounts an independent <code className="text-[#2563EB]">&lt;WebGLCanvas /&gt;</code>{" "}
            layer with <code className="text-[#2563EB]">IntersectionObserver</code>{" "}
            pausing, smooth <code className="text-[#2563EB]">uFade</code> reveal,
            glassmorphic contrast scrim, and RenderJet 3D pointer tilt.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReplayCards}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-medium text-[#09090B] shadow-sm transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#27272A] dark:bg-[#111114] dark:text-[#FAFAFA] dark:hover:border-[#3B82F6] dark:hover:text-[#60A5FA]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Replay Card Fade-Ins</span>
        </button>
      </div>

      {/* 3 SaaS Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Card 1: Pricing Card */}
        <TiltWebGLCard
          title="Lumina Pro Studio"
          subtitle="Unlimited WebGL2 icon fields, WGSL Figma exports & FastAPI shader telemetry."
          badge="Pricing Card"
          mode="silk-strands"
          iconPath={iconPath}
          lightMode={lightMode}
          fadeInMs={850}
          replayKey={cardReplayKey}
          soundEnabled={soundEnabled}
        >
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              $29
            </span>
            <span className="text-xs text-[#71717A] dark:text-[#A1A1AA]">
              / month
            </span>
          </div>

          <ul className="mt-4 space-y-2 text-xs text-[#3F3F46] dark:text-[#D4D4D8]">
            {[
              "Custom SVG → SDF Texture Pipeline",
              "4-Format Code & Figma WGSL Export",
              "60fps Off-Screen Observer Pause",
            ].map((feat) => (
              <li key={feat} className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => playRenderJoySound("click", soundEnabled)}
            className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#09090B] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] dark:bg-[#FAFAFA] dark:text-[#09090B] dark:hover:bg-[#3B82F6] dark:hover:text-white"
          >
            <span>Deploy Backdrop</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </TiltWebGLCard>

        {/* Card 2: AI Agent Card */}
        <TiltWebGLCard
          title="Shader Synthesis Agent"
          subtitle="Autonomous GLSL uniform tuning & real-time SDF contour analysis."
          badge="AI Agent Card"
          mode="chromatic-rays"
          iconPath={ICON_DEFINITIONS.prism.path}
          lightMode={lightMode}
          fadeInMs={1050}
          replayKey={cardReplayKey}
          soundEnabled={soundEnabled}
        >
          <div className="rounded-xl border border-[#E4E4E7]/80 bg-white/80 p-3.5 backdrop-blur-sm dark:border-[#27272A]/90 dark:bg-[#09090B]/75">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-[#09090B] dark:text-[#FAFAFA]">
                <Cpu className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>SDF Field Pass</span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              <div className="flex justify-between">
                <span>uIconTex</span>
                <span className="text-[#09090B] dark:text-[#FAFAFA]">256×256 RGBA8</span>
              </div>
              <div className="flex justify-between">
                <span>uDispersion</span>
                <span className="text-[#09090B] dark:text-[#FAFAFA]">0.82 rad</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => playRenderJoySound("select", soundEnabled)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E4E4E7] bg-white/90 px-4 py-2.5 text-xs font-medium text-[#09090B] transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-[#27272A] dark:bg-[#18181B]/90 dark:text-[#FAFAFA] dark:hover:border-[#3B82F6]"
          >
            <Zap className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Inspect Pipeline</span>
          </button>
        </TiltWebGLCard>

        {/* Card 3: Telemetry Card */}
        <TiltWebGLCard
          title="GPU Frame Telemetry"
          subtitle="Live fragment throughput, DPR clamping & IntersectionObserver state."
          badge="Telemetry Card"
          mode="aurora-mist"
          iconPath={ICON_DEFINITIONS.rings.path}
          lightMode={lightMode}
          fadeInMs={1250}
          replayKey={cardReplayKey}
          soundEnabled={soundEnabled}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#E4E4E7]/80 bg-white/80 p-3 backdrop-blur-sm dark:border-[#27272A]/90 dark:bg-[#09090B]/75">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                Frame Time
              </div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                1.4<span className="text-xs font-normal text-[#71717A]">ms</span>
              </div>
            </div>
            <div className="rounded-xl border border-[#E4E4E7]/80 bg-white/80 p-3 backdrop-blur-sm dark:border-[#27272A]/90 dark:bg-[#09090B]/75">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#71717A]">
                Draw Calls
              </div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                1<span className="text-xs font-normal text-[#71717A]"> / pass</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E4E4E7]/80 bg-white/80 px-3.5 py-2.5 text-xs backdrop-blur-sm dark:border-[#27272A]/90 dark:bg-[#09090B]/75">
            <span className="flex items-center gap-2 text-[#52525B] dark:text-[#A1A1AA]">
              <Activity className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>60 FPS Locked</span>
            </span>
            <span className="font-mono text-[11px] font-medium text-[#2563EB]">
              DPR ≤ 2.0
            </span>
          </div>
        </TiltWebGLCard>
      </div>
    </section>
  );
}
