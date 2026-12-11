import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ICON_DEFINITIONS,
  extractSvgPathData,
  rasterizeIconToDistanceTexture,
} from '../lib/iconMask.js';
import {
  FRAGMENT_SHADER_GLSL,
  PRESET_CONFIGS,
  SHADER_MODES,
  exportShaderCode,
} from '../lib/webglEngine.js';

test('ICON_DEFINITIONS exports 6 distinct geometric SVG path icons', () => {
  const expectedIds = ['starburst', 'prism', 'chevron', 'hex', 'bolt', 'rings'];
  assert.deepEqual(Object.keys(ICON_DEFINITIONS), expectedIds);

  const paths = new Set();
  for (const id of expectedIds) {
    const icon = ICON_DEFINITIONS[id];
    assert.equal(icon.id, id);
    assert.equal(typeof icon.name, 'string');
    assert.equal(typeof icon.path, 'string');
    assert.ok(icon.path.startsWith('M'), `Icon ${id} path should start with M`);
    paths.add(icon.path);
  }
  assert.equal(paths.size, 6, 'All 6 icon SVG paths should be distinct');
});

test('extractSvgPathData handles raw d strings and pasted path/svg snippets', () => {
  const raw = 'M0 0L10 10Z';
  assert.equal(extractSvgPathData(raw), raw);
  assert.equal(extractSvgPathData('<path d="M2 2L20 20Z" fill="#fff" />'), 'M2 2L20 20Z');
  assert.equal(extractSvgPathData('d="M5 5H15V15Z"'), 'M5 5H15V15Z');
});

test('rasterizeIconToDistanceTexture returns Uint8Array RGBA buffer', () => {
  const tex = rasterizeIconToDistanceTexture(ICON_DEFINITIONS.starburst.path, 64);
  assert.ok(tex instanceof Uint8Array);
  assert.equal(tex.length, 64 * 64 * 4);
});

test('SHADER_MODES and PRESET_CONFIGS define all 4 shader modes', () => {
  const expectedModes = ['silk-strands', 'chromatic-rays', 'liquid-caustics', 'aurora-mist'];
  assert.deepEqual(Object.keys(SHADER_MODES), expectedModes);
  assert.deepEqual(Object.keys(PRESET_CONFIGS), expectedModes);

  for (const mode of expectedModes) {
    assert.equal(SHADER_MODES[mode].id, mode);
    assert.equal(PRESET_CONFIGS[mode].mode, mode);
    assert.equal(typeof PRESET_CONFIGS[mode].speed, 'number');
    assert.equal(typeof PRESET_CONFIGS[mode].dispersion, 'number');
  }
});

test('FRAGMENT_SHADER_GLSL is valid WebGL2 #version 300 es with required uniforms', () => {
  assert.ok(FRAGMENT_SHADER_GLSL.startsWith('#version 300 es'));
  const requiredUniforms = [
    'uIconTex',
    'uFade',
    'uMouse',
    'uDispersion',
    'uSpeed',
    'uScale',
    'uRayDensity',
    'uLightMode',
  ];
  for (const uniform of requiredUniforms) {
    assert.ok(
      FRAGMENT_SHADER_GLSL.includes(uniform),
      `FRAGMENT_SHADER_GLSL must declare ${uniform}`
    );
  }
});

test('exportShaderCode generates valid code for all 4 export formats', () => {
  const config = { ...PRESET_CONFIGS['chromatic-rays'], lightMode: true };

  const reactCode = exportShaderCode({ format: 'webgl-react', config, iconId: 'prism' });
  assert.ok(reactCode.includes('<WebGLCanvas'));
  assert.ok(reactCode.includes('mode="chromatic-rays"'));
  assert.ok(reactCode.includes('ICON_DEFINITIONS.prism.path'));

  const glslCode = exportShaderCode({ format: 'raw-glsl', config, iconId: 'prism' });
  assert.ok(glslCode.includes('#version 300 es'));
  assert.ok(glslCode.includes('uIconTex'));

  const cssCode = exportShaderCode({ format: 'css-fade-card', config, iconId: 'prism' });
  assert.ok(cssCode.includes('@keyframes luminagl-fade'));
  assert.ok(cssCode.includes(ICON_DEFINITIONS.prism.path));

  const wgslCode = exportShaderCode({ format: 'figma-wgsl', config, iconId: 'prism' });
  assert.ok(wgslCode.includes('@fragment'));
  assert.ok(wgslCode.includes('fn fs_main'));
  assert.ok(wgslCode.includes('textureSample(uIconTex'));

  assert.throws(
    () => exportShaderCode({ format: 'unknown-format', config, iconId: 'prism' }),
    /Unsupported export format/
  );
});
