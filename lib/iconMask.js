/**
 * Icon Mask & Distance Field Generator
 *
 * Provides 6 geometric SVG icon definitions and a pure-JS 2D canvas
 * rasterizer + exact Euclidean Distance Transform (EDT) to produce
 * RGBA Uint8Array textures for WebGL2 `sampler2D uIconTex`.
 */

export const ICON_DEFINITIONS = {
  starburst: {
    id: 'starburst',
    name: 'Starburst',
    viewBox: '0 0 24 24',
    path: 'M12 1.5L14.4 8.2L21.5 7.2L16.2 12L21.5 16.8L14.4 15.8L12 22.5L9.6 15.8L2.5 16.8L7.8 12L2.5 7.2L9.6 8.2Z',
  },
  prism: {
    id: 'prism',
    name: 'Prism',
    viewBox: '0 0 24 24',
    path: 'M12 2.5L21.5 19.5H2.5L12 2.5ZM12 7.2L6.4 17.2H17.6L12 7.2Z',
  },
  chevron: {
    id: 'chevron',
    name: 'Chevron',
    viewBox: '0 0 24 24',
    path: 'M4 6.5L12 13.5L20 6.5L22 8.8L12 17.8L2 8.8Z M6 13.5L12 18.8L18 13.5L19.5 15.2L12 21.8L4.5 15.2Z',
  },
  hex: {
    id: 'hex',
    name: 'Hexagon',
    viewBox: '0 0 24 24',
    path: 'M12 2L20.66 7V17L12 22L3.34 17V7L12 2ZM12 5.4L6.3 8.7V15.3L12 18.6L17.7 15.3V8.7L12 5.4Z',
  },
  bolt: {
    id: 'bolt',
    name: 'Bolt',
    viewBox: '0 0 24 24',
    path: 'M13.5 1.5L4.5 13.2H11.2L9.8 22.5L19.5 10.2H12.6L13.5 1.5Z',
  },
  rings: {
    id: 'rings',
    name: 'Concentric Rings',
    viewBox: '0 0 24 24',
    path: 'M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM12 5.2A6.8 6.8 0 1 1 12 18.8A6.8 6.8 0 1 1 12 5.2ZM12 8.5A3.5 3.5 0 1 0 12 15.5A3.5 3.5 0 1 0 12 8.5Z',
  },
};

export const ICON_LIST = Object.values(ICON_DEFINITIONS);

/**
 * Extracts a clean SVG path `d` attribute string from raw path commands,
 * a `d="..."` snippet, or a pasted `<path ...>` / `<svg ...>` string.
 */
export function extractSvgPathData(input) {
  if (!input || typeof input !== 'string') {
    return ICON_DEFINITIONS.starburst.path;
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return ICON_DEFINITIONS.starburst.path;
  }

  const dMatch = trimmed.match(/\bd\s*=\s*["']([^"']+)["']/i);
  if (dMatch && dMatch[1]) {
    return dMatch[1].trim();
  }

  return trimmed;
}

/**
 * 1D squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher).
 * Computes exact squared distances in O(n).
 */
function edt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

/**
 * Computes a 2D Euclidean Distance Transform on a binary mask.
 * Returns Float32Array of Euclidean distances to the nearest foreground pixel.
 */
function computeEuclideanDistanceField(binaryMask, size) {
  const INF = 1e12;
  const total = size * size;
  const grid = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    grid[i] = binaryMask[i] ? 0 : INF;
  }

  const f = new Float32Array(size);
  const d = new Float32Array(size);
  const v = new Int32Array(size);
  const z = new Float32Array(size + 1);

  // Pass 1: columns
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      f[y] = grid[y * size + x];
    }
    edt1d(f, size, d, v, z);
    for (let y = 0; y < size; y++) {
      grid[y * size + x] = d[y];
    }
  }

  // Pass 2: rows
  for (let y = 0; y < size; y++) {
    const offset = y * size;
    for (let x = 0; x < size; x++) {
      f[x] = grid[offset + x];
    }
    edt1d(f, size, d, v, z);
    for (let x = 0; x < size; x++) {
      grid[offset + x] = Math.sqrt(d[x]);
    }
  }

  return grid;
}

/**
 * Measures the bounding box of an SVG path using a temporary SVG element
 * when running in a browser DOM environment. Falls back to 24x24 viewBox.
 */
function measurePathBounds(pathData) {
  if (typeof document === 'undefined' || !document.createElementNS) {
    return { x: 0, y: 0, width: 24, height: 24 };
  }

  try {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.style.visibility = 'hidden';
    svg.style.pointerEvents = 'none';

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', pathData);
    svg.appendChild(path);
    document.body.appendChild(svg);

    const bbox = path.getBBox();
    document.body.removeChild(svg);

    if (bbox && bbox.width > 0 && bbox.height > 0) {
      return {
        x: bbox.x,
        y: bbox.y,
        width: bbox.width,
        height: bbox.height,
      };
    }
  } catch {
    // Fallback to standard 24x24 icon coordinate space
  }

  return { x: 0, y: 0, width: 24, height: 24 };
}

/**
 * Generates a fallback radial distance texture for non-DOM / SSR environments.
 */
function createFallbackRadialTexture(size) {
  const data = new Uint8Array(size * size * 4);
  const half = size * 0.5;
  const iconRadius = size * 0.24;
  const maxDist = size * 0.45;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - half;
      const dy = y - half;
      const r = Math.hypot(dx, dy);
      const distOut = Math.max(0, r - iconRadius);
      const distIn = Math.max(0, iconRadius - r);

      const inside = r <= iconRadius ? 255 : Math.max(0, Math.round(255 * (1 - Math.min(1, distOut / 2))));
      const radialField = Math.max(0, Math.min(255, Math.round(255 * (1 - distOut / maxDist))));
      const signed = r <= iconRadius
        ? Math.min(255, Math.round(128 + (distIn / iconRadius) * 127))
        : Math.max(0, Math.round(128 - (distOut / maxDist) * 128));

      const idx = (y * size + x) * 4;
      data[idx] = inside;
      data[idx + 1] = radialField;
      data[idx + 2] = signed;
      data[idx + 3] = 255;
    }
  }

  return data;
}

/**
 * Rasterizes an SVG path onto an offscreen 2D canvas and computes a smooth
 * radial distance & edge mask (`Uint8Array` RGBA, `size * size * 4`).
 *
 * Channels:
 * - R: Anti-aliased icon fill mask (0..255)
 * - G: Smooth outward radial distance field (255 inside/on edge -> 0 at max radius)
 * - B: Signed distance field (128 at contour boundary, >128 inside, <128 outside)
 * - A: 255 (opaque)
 *
 * @param {string} svgPath - SVG path `d` string or `<path d="...">` snippet
 * @param {number} [size=256] - Square texture dimension in pixels
 * @returns {Uint8Array} RGBA pixel buffer of length `size * size * 4`
 */
export function rasterizeIconToDistanceTexture(svgPath, size = 256) {
  const safeSize = Math.max(16, Math.min(1024, Math.floor(size) || 256));
  const pathData = extractSvgPathData(svgPath);

  // Graceful SSR / Node.js fallback when Canvas2D or Path2D is unavailable
  const hasCanvas =
    typeof OffscreenCanvas !== 'undefined' ||
    (typeof document !== 'undefined' && typeof document.createElement === 'function');
  const hasPath2D = typeof Path2D !== 'undefined';

  if (!hasCanvas || !hasPath2D) {
    return createFallbackRadialTexture(safeSize);
  }

  let canvas;
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(safeSize, safeSize);
  } else {
    canvas = document.createElement('canvas');
    canvas.width = safeSize;
    canvas.height = safeSize;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return createFallbackRadialTexture(safeSize);
  }

  ctx.clearRect(0, 0, safeSize, safeSize);

  const bounds = measurePathBounds(pathData);
  const targetSpan = safeSize * 0.56;
  const maxDim = Math.max(bounds.width, bounds.height, 1e-3);
  const scale = targetSpan / maxDim;

  const cx = bounds.x + bounds.width * 0.5;
  const cy = bounds.y + bounds.height * 0.5;

  ctx.save();
  ctx.translate(safeSize * 0.5, safeSize * 0.5);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  try {
    const p2d = new Path2D(pathData);
    ctx.fillStyle = '#ffffff';
    ctx.fill(p2d, 'evenodd');
  } catch {
    ctx.restore();
    return createFallbackRadialTexture(safeSize);
  }
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, safeSize, safeSize).data;
  const total = safeSize * safeSize;
  const insideMask = new Uint8Array(total);
  const outsideMask = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const alpha = imgData[i * 4 + 3];
    const isInside = alpha >= 128 ? 1 : 0;
    insideMask[i] = isInside;
    outsideMask[i] = isInside ? 0 : 1;
  }

  const distOutside = computeEuclideanDistanceField(insideMask, safeSize);
  const distInside = computeEuclideanDistanceField(outsideMask, safeSize);
  const maxRadius = safeSize * 0.45;
  const maxInner = safeSize * 0.18;

  const out = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    const alpha = imgData[i * 4 + 3];
    const dOut = distOutside[i];
    const dIn = distInside[i];

    // Smooth outward distance falloff (1.0 at icon & contour -> 0.0 at maxRadius)
    const normalizedOut = Math.max(0, Math.min(1, 1 - dOut / maxRadius));
    // Smooth curve for richer shader gradients
    const smoothField = normalizedOut * normalizedOut * (3 - 2 * normalizedOut);

    // Signed distance centered at 128
    let signedNorm;
    if (dOut > 0) {
      signedNorm = 0.5 - Math.min(0.5, (dOut / maxRadius) * 0.5);
    } else {
      signedNorm = 0.5 + Math.min(0.5, (dIn / maxInner) * 0.5);
    }

    const idx = i * 4;
    out[idx] = alpha;
    out[idx + 1] = Math.round(smoothField * 255);
    out[idx + 2] = Math.round(signedNorm * 255);
    out[idx + 3] = 255;
  }

  return out;
}
