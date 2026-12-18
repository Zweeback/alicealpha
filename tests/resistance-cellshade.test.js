// Syntax- und Konstruktionscheck fuer den RESISTANCE Cell-Shade-Shader.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CELL_SHADE_VERSION, createCellShadeMaterial, createOutlineMaterial, addInkOutline,
  updateOutlineResolution, cellShadeFragmentShader, outlineVertexShader,
} from '../public/resistance/shaders/cellShade.js';

test('cell-shade shader version', () => {
  assert.equal(CELL_SHADE_VERSION, '0.1.0');
});

test('cell-shade material hat quantisierte Baender und harte Steps', () => {
  const m = createCellShadeMaterial({ color: 0xff8866, bands: 3 });
  assert.equal(m.uniforms.uBands.value, 3);
  assert.ok(m.uniforms.uColor.value.isColor);
  assert.match(cellShadeFragmentShader, /floor\(/);
  assert.match(cellShadeFragmentShader, /step\(uSpecStep/);
  assert.match(cellShadeFragmentShader, /step\(uRimStep/);
});

test('outline ist inverted hull mit pixelkonstanter Dicke', () => {
  const o = createOutlineMaterial({ thicknessPx: 3 });
  assert.equal(o.side, THREE.BackSide);
  assert.equal(o.uniforms.uOutlinePx.value, 3);
  assert.match(outlineVertexShader, /uResolution/);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1), createCellShadeMaterial());
  const ink = addInkOutline(mesh);
  assert.equal(ink.parent, mesh);
  assert.equal(ink.material.side, THREE.BackSide);
  updateOutlineResolution(mesh, 640, 360);
  assert.deepEqual(ink.material.uniforms.uResolution.value.toArray(), [640, 360]);
});
