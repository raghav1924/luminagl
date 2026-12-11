"""Unit tests for LuminaGL FastAPI backend."""

from __future__ import annotations

import asyncio
import sys
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import GlslInspectRequest, health, inspect_glsl, list_shaders  # noqa: E402


SAMPLE_SHADER = """#version 300 es
precision highp float;

uniform sampler2D uIconTex;
uniform float uTime;
uniform float uSpeed;
uniform float uFade;
uniform vec2 uMouse;

in vec2 vUv;
out vec4 fragColor;

void main() {
    vec4 iconSample = texture(uIconTex, vUv);
    float wave = 0.0;
    for (int i = 0; i < 4; i++) {
        wave += sin(vUv.x * 6.2831 + uTime * uSpeed + float(i));
    }
    vec3 col = vec3(iconSample.r, abs(wave) * 0.25, uMouse.x);
    fragColor = vec4(col * uFade, 1.0);
}
"""


class TestLuminaGLApi(unittest.TestCase):
    """Tests for health, list_shaders, and inspect_glsl endpoints."""

    def test_health(self) -> None:
        result = asyncio.run(health())
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["service"], "luminagl-api")

    def test_list_shaders(self) -> None:
        result = asyncio.run(list_shaders())
        shaders = result["shaders"]
        ids = [s["id"] for s in shaders]
        for expected_id in ("silk-strands", "chromatic-rays", "liquid-caustics", "aurora-mist"):
            self.assertIn(expected_id, ids)
        self.assertGreaterEqual(result["curated_count"], 4)

    def test_inspect_glsl(self) -> None:
        payload = GlslInspectRequest(code=SAMPLE_SHADER)
        result = asyncio.run(inspect_glsl(payload))

        uniform_names = [u["name"] for u in result["uniforms"]]
        self.assertEqual(uniform_names, ["uIconTex", "uTime", "uSpeed", "uFade", "uMouse"])
        self.assertTrue(result["webgl2_compatible"])

        cost = result["gpu_cost_estimate"]
        self.assertIn(cost["tier"], ("low", "medium", "high"))
        self.assertEqual(cost["texture_samples"], 1)
        self.assertEqual(cost["loop_count"], 1)
        self.assertGreaterEqual(cost["math_ops"], 1)

        rm = result["reduced_motion_ready"]
        self.assertTrue(rm["ready"])
        self.assertIn("uSpeed", rm["signals"])
        self.assertIn("uFade", rm["signals"])


if __name__ == "__main__":
    unittest.main()
