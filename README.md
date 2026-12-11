# LuminaGL

> **Icon-Driven WebGL2 Shader Studio, Interactive Learning Guide & Multi-Surface Backdrop Engine** — Select or paste any SVG icon (`d="..."`) and watch real-time **WebGL2 GLSL** shaders (**Silk Strands**, **Chromatic Rays**, **Liquid Caustics**, **Aurora Mist**) radiate directly from its Euclidean Distance Field (`uIconTex`), deploy live WebGL backdrops inside SaaS cards with smooth `uFade` fade-in, learn how WebGL `<canvas>` works under the hood, and export **React WebGL2**, **Raw GLSL**, **CSS Fade Card**, and **Figma WGSL** code.

Built with **JavaScript** (Next.js 15 + React 19 + Tailwind CSS + Raw WebGL2), reusable **RenderJoy** (`sound-engine.js`) and **RenderJet** spatial card physics, and a lightweight **FastAPI** (`Python`) backend.

---

## Screenshots

### Hero Stage & Icon-Driven WebGL2 Silk Strands
![LuminaGL Studio Overview](docs/screenshots/01-studio-overview.png)

### Live WebGL Card Backdrops & Interactive Learning Guide
![LuminaGL Card Backdrops and Learning Guide](docs/screenshots/02-full-workbench.png)

---

## Key Features

- **Icon-Driven Euclidean Distance Field (`lib/iconMask.js`)**:
  - Rasterizes any built-in geometric icon (`Starburst`, `Prism`, `Chevron`, `Hexagon`, `Bolt`, `Concentric Rings`) or custom user-pasted SVG `d="..."` path onto an offscreen 256×256 canvas, computes a 2-pass Euclidean Distance Transform (`Uint8Array` RGBA), and uploads it as `sampler2D uIconTex`.
- **4 Live WebGL2 `#version 300 es` Modes (`lib/webglEngine.js`)**:
  - **Silk Strands**, **Chromatic Rays**, **Liquid Caustics**, and **Aurora Mist** — with live `uFade` smooth fade-in, `uMouse` pointer parallax, `uDispersion`, `uSpeed`, `uScale`, `uRayDensity`, and `uLightMode`.
- **Multi-Surface Card Backdrops (`components/WebGLCardShowcase.jsx`)**:
  - Demonstrates live `<WebGLCanvas />` backdrops inside Pricing, AI Agent, and Telemetry SaaS cards with `IntersectionObserver` off-screen pausing and `RenderJet`-style 3D pointer tilt.
- **Interactive WebGL & GLSL Learning Guide (`components/WebGLLearningGuide.jsx`)**:
  - Explains how `<canvas>` + WebGL2 works, what uniforms/GLSL to edit, and how to author 5 distinct procedural canvas backgrounds.
- **4-Format Code Exporter**:
  - Exports **React WebGL2**, **Raw GLSL**, **CSS Fade Card**, and **Figma WGSL Shader** (`main.ts` for Figma Shaders).
- **Lightweight FastAPI Backend (`backend/main.py`)**:
  - Serves `GET /api/health`, `GET /api/shaders`, `POST /api/shaders`, `DELETE /api/shaders/{id}`, and `POST /api/glsl/inspect`.

---

## Quick Start

### 1. Frontend (Next.js + JavaScript)
```bash
npm install
npm run dev
# Open http://localhost:8099
```

### 2. Backend (FastAPI + Python, optional)
```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8100
```

### 3. Run Tests & Build
```bash
npm test
npm run build
backend/.venv/bin/python -m unittest backend/test_api.py
```

---

## Author

Built by **Jatin Sharma** ([https://jatinsh.netlify.app/](https://jatinsh.netlify.app/)) • MIT License
