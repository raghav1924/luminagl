"use client";

import { useEffect, useRef, useState } from "react";
import { ICON_DEFINITIONS, extractSvgPathData, rasterizeIconToDistanceTexture } from "../lib/iconMask";
import {
  FRAGMENT_SHADER_GLSL,
  PRESET_CONFIGS,
  SHADER_MODES,
  VERTEX_SHADER_GLSL,
} from "../lib/webglEngine";

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    console.warn("LuminaGL shader compile error:", info);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("LuminaGL program link error:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function rgbArrayToCss(rgb, alpha = 1) {
  const r = Math.round((rgb?.[0] ?? 0.4) * 255);
  const g = Math.round((rgb?.[1] ?? 0.5) * 255);
  const b = Math.round((rgb?.[2] ?? 0.95) * 255);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function WebGLCanvas({
  mode = "silk-strands",
  iconPath = ICON_DEFINITIONS.starburst.path,
  speed,
  scale,
  dispersion,
  rayDensity,
  fadeInMs,
  lightMode = false,
  replayKey = 0,
  colors,
  className = "",
  style,
  onFallback,
}) {
  const canvasRef = useRef(null);
  const [useFallback2D, setUseFallback2D] = useState(false);

  const preset = PRESET_CONFIGS[mode] || PRESET_CONFIGS["silk-strands"];
  const resolvedSpeed = speed ?? preset.speed;
  const resolvedScale = scale ?? preset.scale;
  const resolvedDispersion = dispersion ?? preset.dispersion;
  const resolvedRayDensity = rayDensity ?? preset.rayDensity;
  const resolvedFadeInMs = fadeInMs ?? preset.fadeInMs;
  const resolvedColors = {
    ...preset.colors,
    ...(colors || {}),
  };

  // Mutable ref for live uniform updates without tearing down WebGL context
  const paramsRef = useRef({
    mode,
    speed: resolvedSpeed,
    scale: resolvedScale,
    dispersion: resolvedDispersion,
    rayDensity: resolvedRayDensity,
    fadeInMs: resolvedFadeInMs,
    lightMode,
    colors: resolvedColors,
  });

  paramsRef.current = {
    mode,
    speed: resolvedSpeed,
    scale: resolvedScale,
    dispersion: resolvedDispersion,
    rayDensity: resolvedRayDensity,
    fadeInMs: resolvedFadeInMs,
    lightMode,
    colors: resolvedColors,
  };

  const glStateRef = useRef({
    gl: null,
    iconTex: null,
    fadeStartTime: 0,
    needsRender: true,
  });

  // Re-trigger smooth fade-in whenever replayKey changes
  useEffect(() => {
    glStateRef.current.fadeStartTime = performance.now();
    glStateRef.current.needsRender = true;
  }, [replayKey]);

  // Upload updated icon distance texture whenever iconPath changes
  useEffect(() => {
    const { gl, iconTex } = glStateRef.current;
    if (!gl || !iconTex) return;

    const texData = rasterizeIconToDistanceTexture(iconPath, 256);
    gl.bindTexture(gl.TEXTURE_2D, iconTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, texData);
    glStateRef.current.needsRender = true;
  }, [iconPath]);

  // Main WebGL2 lifecycle
  useEffect(() => {
    if (useFallback2D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      powerPreference: "high-performance",
    });

    if (!gl) {
      setUseFallback2D(true);
      onFallback?.("webgl2-unavailable");
      return;
    }

    const program = createProgram(gl, VERTEX_SHADER_GLSL, FRAGMENT_SHADER_GLSL);
    if (!program) {
      setUseFallback2D(true);
      onFallback?.("shader-compile-failed");
      return;
    }

    // Full-screen quad
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Icon distance field texture
    const iconTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, iconTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const initialTex = rasterizeIconToDistanceTexture(iconPath, 256);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, initialTex);

    glStateRef.current.gl = gl;
    glStateRef.current.iconTex = iconTex;
    glStateRef.current.fadeStartTime = performance.now();
    glStateRef.current.needsRender = true;

    const uniforms = {
      uIconTex: gl.getUniformLocation(program, "uIconTex"),
      uResolution: gl.getUniformLocation(program, "uResolution"),
      uTime: gl.getUniformLocation(program, "uTime"),
      uFade: gl.getUniformLocation(program, "uFade"),
      uMouse: gl.getUniformLocation(program, "uMouse"),
      uDispersion: gl.getUniformLocation(program, "uDispersion"),
      uSpeed: gl.getUniformLocation(program, "uSpeed"),
      uScale: gl.getUniformLocation(program, "uScale"),
      uRayDensity: gl.getUniformLocation(program, "uRayDensity"),
      uLightMode: gl.getUniformLocation(program, "uLightMode"),
      uMode: gl.getUniformLocation(program, "uMode"),
      uColorPrimary: gl.getUniformLocation(program, "uColorPrimary"),
      uColorSecondary: gl.getUniformLocation(program, "uColorSecondary"),
      uColorAccent: gl.getUniformLocation(program, "uColorAccent"),
    };

    const mouseTarget = { x: 0.5, y: 0.5 };
    const mouseCurrent = { x: 0.5, y: 0.5 };
    let isVisible = true;
    let reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    const handlePointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseTarget.x = (e.clientX - rect.left) / rect.width;
      mouseTarget.y = 1.0 - (e.clientY - rect.top) / rect.height;
      glStateRef.current.needsRender = true;
    };

    const handlePointerLeave = () => {
      mouseTarget.x = 0.5;
      mouseTarget.y = 0.5;
      glStateRef.current.needsRender = true;
    };

    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerleave", handlePointerLeave);

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        glStateRef.current.needsRender = true;
      }
    };

    resizeCanvas();
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(resizeCanvas) : null;
    resizeObserver?.observe(canvas);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (entry) {
                isVisible = entry.isIntersecting;
                if (isVisible) glStateRef.current.needsRender = true;
              }
            },
            { threshold: 0.01 }
          )
        : null;
    intersectionObserver?.observe(canvas);

    const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const handleMotionChange = (e) => {
      reducedMotion = e.matches;
      glStateRef.current.needsRender = true;
    };
    motionQuery?.addEventListener?.("change", handleMotionChange);

    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now) => {
      rafId = requestAnimationFrame(renderFrame);
      if (!isVisible) return;

      const p = paramsRef.current;
      const elapsedFade = now - glStateRef.current.fadeStartTime;
      const fadeDuration = Math.max(1, p.fadeInMs || 900);
      const rawFade = Math.min(1, elapsedFade / fadeDuration);
      const uFade = rawFade * rawFade * (3 - 2 * rawFade);

      if (reducedMotion && rawFade >= 1 && !glStateRef.current.needsRender) {
        return;
      }
      glStateRef.current.needsRender = false;

      mouseCurrent.x += (mouseTarget.x - mouseCurrent.x) * 0.08;
      mouseCurrent.y += (mouseTarget.y - mouseCurrent.y) * 0.08;

      const modeIndex = SHADER_MODES[p.mode]?.modeIndex ?? 0;
      const uTime = reducedMotion ? 1.2 : (now - startTime) * 0.001;

      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, iconTex);
      gl.uniform1i(uniforms.uIconTex, 0);

      gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uTime, uTime);
      gl.uniform1f(uniforms.uFade, uFade);
      gl.uniform2f(uniforms.uMouse, mouseCurrent.x, mouseCurrent.y);
      gl.uniform1f(uniforms.uDispersion, p.dispersion);
      gl.uniform1f(uniforms.uSpeed, p.speed);
      gl.uniform1f(uniforms.uScale, p.scale);
      gl.uniform1f(uniforms.uRayDensity, p.rayDensity);
      gl.uniform1f(uniforms.uLightMode, p.lightMode ? 1.0 : 0.0);
      gl.uniform1i(uniforms.uMode, modeIndex);

      gl.uniform3fv(uniforms.uColorPrimary, p.colors.primary);
      gl.uniform3fv(uniforms.uColorSecondary, p.colors.secondary);
      gl.uniform3fv(uniforms.uColorAccent, p.colors.accent);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      motionQuery?.removeEventListener?.("change", handleMotionChange);
      gl.deleteTexture(iconTex);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      glStateRef.current.gl = null;
      glStateRef.current.iconTex = null;
    };
  }, [useFallback2D, onFallback]);

  // Graceful 2D Canvas fallback
  useEffect(() => {
    if (!useFallback2D) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    canvas.width = w;
    canvas.height = h;

    const p = paramsRef.current;
    ctx.fillStyle = p.lightMode ? "#f5f6fb" : "#07080f";
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.45 * p.scale;
    const grad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
    grad.addColorStop(0, rgbArrayToCss(p.colors.primary, 0.55));
    grad.addColorStop(0.55, rgbArrayToCss(p.colors.secondary, 0.3));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (typeof Path2D !== "undefined") {
      try {
        const pathData = extractSvgPathData(iconPath);
        const iconSize = Math.min(w, h) * 0.25 * p.scale;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(iconSize / 24, iconSize / 24);
        ctx.translate(-12, -12);
        ctx.fillStyle = p.lightMode ? "rgba(17, 24, 39, 0.8)" : "rgba(248, 250, 252, 0.85)";
        ctx.fill(new Path2D(pathData), "evenodd");
        ctx.restore();
      } catch {
        // Ignore invalid custom path in fallback
      }
    }
  }, [useFallback2D, iconPath, mode, lightMode, scale, replayKey]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        ...style,
      }}
      aria-label={`LuminaGL ${mode} shader canvas`}
    />
  );
}
