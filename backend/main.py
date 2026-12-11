"""FastAPI backend for LuminaGL WebGL2 Icon-Driven Shader Studio."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
CUSTOM_SHADERS_FILE = BASE_DIR / "custom_shaders.json"

CURATED_SHADERS: list[dict[str, Any]] = [
    {
        "id": "silk-strands",
        "name": "Silk Strands",
        "mode": "silk-strands",
        "description": "Flowing directional silk filaments radiating from icon contours with subtle pointer parallax.",
        "iconId": "starburst",
        "speed": 1.0,
        "scale": 1.15,
        "dispersion": 0.45,
        "rayDensity": 1.2,
        "fadeInMs": 900,
        "lightMode": False,
        "isCustom": False,
    },
    {
        "id": "chromatic-rays",
        "name": "Chromatic Rays",
        "mode": "chromatic-rays",
        "description": "Prismatic spectral rays refracting outward along the signed distance field of the icon.",
        "iconId": "prism",
        "speed": 1.1,
        "scale": 1.0,
        "dispersion": 0.85,
        "rayDensity": 1.5,
        "fadeInMs": 850,
        "lightMode": False,
        "isCustom": False,
    },
    {
        "id": "liquid-caustics",
        "name": "Liquid Caustics",
        "mode": "liquid-caustics",
        "description": "Refractive water-like caustic interference ripples hugging geometric edges.",
        "iconId": "rings",
        "speed": 0.9,
        "scale": 1.25,
        "dispersion": 0.55,
        "rayDensity": 1.0,
        "fadeInMs": 1000,
        "lightMode": False,
        "isCustom": False,
    },
    {
        "id": "aurora-mist",
        "name": "Aurora Mist",
        "mode": "aurora-mist",
        "description": "Soft volumetric northern-lights ribbons drifting around the icon silhouette.",
        "iconId": "hex",
        "speed": 0.75,
        "scale": 1.3,
        "dispersion": 0.65,
        "rayDensity": 0.9,
        "fadeInMs": 1100,
        "lightMode": False,
        "isCustom": False,
    },
]

CURATED_IDS = {shader["id"] for shader in CURATED_SHADERS}


class ShaderCreate(BaseModel):
    """Payload for saving a custom shader preset."""

    name: str = Field(..., min_length=1, max_length=80)
    mode: str = Field(..., min_length=1, max_length=64)
    description: str = Field(default="", max_length=300)
    iconId: str = Field(default="starburst", min_length=1, max_length=64)
    speed: float = Field(default=1.0, ge=0.0, le=5.0)
    scale: float = Field(default=1.0, ge=0.1, le=5.0)
    dispersion: float = Field(default=0.5, ge=0.0, le=2.0)
    rayDensity: float = Field(default=1.0, ge=0.1, le=5.0)
    fadeInMs: int = Field(default=900, ge=0, le=10000)
    lightMode: bool = False


class GlslInspectRequest(BaseModel):
    """Payload for inspecting a GLSL fragment/vertex shader."""

    code: str = Field(..., min_length=1, max_length=100000)


def _load_custom_shaders(storage_path: Path = CUSTOM_SHADERS_FILE) -> list[dict[str, Any]]:
    if not storage_path.exists():
        return []
    try:
        data = json.loads(storage_path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_custom_shaders(shaders: list[dict[str, Any]], storage_path: Path = CUSTOM_SHADERS_FILE) -> None:
    storage_path.write_text(json.dumps(shaders, indent=2), encoding="utf-8")


app = FastAPI(
    title="LuminaGL Backend API",
    description="Preset persistence and GLSL shader inspection API for LuminaGL.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict[str, str]:
    """Return service health status."""
    return {"status": "ok", "service": "luminagl-api", "version": "1.0.0"}


@app.get("/api/shaders")
async def list_shaders() -> dict[str, Any]:
    """Return the 4 curated presets plus any saved custom presets."""
    custom = _load_custom_shaders()
    all_shaders = [*CURATED_SHADERS, *custom]
    return {
        "shaders": all_shaders,
        "curated_count": len(CURATED_SHADERS),
        "custom_count": len(custom),
    }


@app.post("/api/shaders", status_code=status.HTTP_201_CREATED)
async def create_shader(payload: ShaderCreate) -> dict[str, Any]:
    """Persist a new custom shader preset to backend/custom_shaders.json."""
    custom = _load_custom_shaders()
    slug = re.sub(r"[^a-z0-9]+", "-", payload.name.lower()).strip("-") or "custom"
    shader_id = f"{slug}-{uuid.uuid4().hex[:6]}"
    if shader_id in CURATED_IDS:
        shader_id = f"custom-{shader_id}"

    record: dict[str, Any] = {
        "id": shader_id,
        **payload.model_dump(),
        "isCustom": True,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    custom.append(record)
    _save_custom_shaders(custom)
    return record


@app.delete("/api/shaders/{shader_id}")
async def delete_shader(shader_id: str) -> dict[str, Any]:
    """Delete a saved custom shader preset by ID."""
    if shader_id in CURATED_IDS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot delete curated preset '{shader_id}'.",
        )
    custom = _load_custom_shaders()
    remaining = [s for s in custom if s.get("id") != shader_id]
    if len(remaining) == len(custom):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Custom shader '{shader_id}' not found.",
        )
    _save_custom_shaders(remaining)
    return {"deleted": True, "id": shader_id}


_UNIFORM_RE = re.compile(
    r"\buniform\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\[[^\]]*\])?\s*;"
)
_TEXTURE_RE = re.compile(r"\b(?:texture|texture2D|texelFetch|textureLod)\s*\(")
_LOOP_RE = re.compile(r"\b(?:for|while)\s*\(")
_TRIG_RE = re.compile(r"\b(?:sin|cos|tan|atan|pow|exp|log|sqrt|length|normalize|dFdx|dFdy)\s*\(")
_BRANCH_RE = re.compile(r"\bif\s*\(")


@app.post("/api/glsl/inspect")
async def inspect_glsl(payload: GlslInspectRequest) -> dict[str, Any]:
    """Analyze a GLSL shader for uniforms, GPU cost estimate, and prefers-reduced-motion readiness."""
    code = payload.code

    uniforms = [
        {"type": match.group(1), "name": match.group(2)}
        for match in _UNIFORM_RE.finditer(code)
    ]
    uniform_names = {u["name"] for u in uniforms}

    texture_samples = len(_TEXTURE_RE.findall(code))
    loop_count = len(_LOOP_RE.findall(code))
    math_ops = len(_TRIG_RE.findall(code))
    branch_count = len(_BRANCH_RE.findall(code))
    line_count = len(code.splitlines())

    cost_score = texture_samples * 6 + loop_count * 12 + math_ops * 2 + branch_count * 2
    if cost_score >= 60:
        cost_tier = "high"
    elif cost_score >= 25:
        cost_tier = "medium"
    else:
        cost_tier = "low"

    motion_signals: list[str] = []
    for candidate in ("uSpeed", "uFade", "uReducedMotion", "reducedMotion"):
        if candidate in uniform_names or re.search(rf"\b{candidate}\b", code):
            motion_signals.append(candidate)

    uses_time = bool(re.search(r"\b(?:uTime|u_time|iTime)\b", code))
    # Ready if explicit motion/fade uniforms exist, or if shader does not animate via time.
    reduced_motion_ready = len(motion_signals) > 0 or not uses_time
    recommendation = (
        "Shader exposes motion/fade controls for prefers-reduced-motion."
        if reduced_motion_ready
        else "Expose uSpeed or uReducedMotion uniform so time-based animation can pause or attenuate."
    )

    webgl2_compatible = "#version 300 es" in code or "gl_FragColor" not in code

    return {
        "uniforms": uniforms,
        "uniform_count": len(uniforms),
        "webgl2_compatible": webgl2_compatible,
        "line_count": line_count,
        "gpu_cost_estimate": {
            "tier": cost_tier,
            "score": cost_score,
            "texture_samples": texture_samples,
            "loop_count": loop_count,
            "math_ops": math_ops,
            "branch_count": branch_count,
        },
        "reduced_motion_ready": {
            "ready": reduced_motion_ready,
            "uses_time": uses_time,
            "signals": motion_signals,
            "recommendation": recommendation,
        },
    }


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8100)
