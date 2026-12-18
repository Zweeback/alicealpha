import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodeWav, gladosPiperDir } from '../server/gladosPiper.js';

const saved = {};
function makeModel(dir) {
  fs.mkdirSync(path.join(dir, 'espeak-ng-data'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'de_DE-glados-medium.onnx'), 'x');
  fs.writeFileSync(path.join(dir, 'tokens.txt'), 'x');
}

describe('German GLaDOS Piper voice', () => {
  let tmp;
  beforeEach(() => {
    for (const k of ['ALICE_GLADOS_PIPER_DIR', 'ALICE_GLADOS_PIPER_ROOT']) saved[k] = process.env[k];
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'glados-piper-'));
    process.env.ALICE_GLADOS_PIPER_ROOT = path.join(tmp, 'voices');
  });
  afterEach(() => {
    for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('encodes PCM16 mono WAV', () => {
    const wav = encodeWav(new Float32Array([0, 0.5, -1, 1]), 22050);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(24)).toBe(22050);
    expect(wav.length).toBe(44 + 8);
  });
  it('stays disabled without an installed model', () => {
    process.env.ALICE_GLADOS_PIPER_DIR = '/nonexistent';
    expect(gladosPiperDir()).toBeNull();
  });
  it('accepts a complete model inside the approved root', () => {
    const dir = path.join(tmp, 'voices', 'vits-piper-de_DE-glados-medium');
    makeModel(dir);
    process.env.ALICE_GLADOS_PIPER_DIR = dir;
    expect(gladosPiperDir()).toBe(fs.realpathSync(dir));
  });
  it('rejects a directory outside the approved root', () => {
    const dir = path.join(tmp, 'elsewhere');
    makeModel(dir);
    process.env.ALICE_GLADOS_PIPER_DIR = dir;
    expect(gladosPiperDir()).toBeNull();
  });
  it('rejects an incomplete model directory', () => {
    const dir = path.join(tmp, 'voices', 'broken');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'de_DE-glados-medium.onnx'), 'x');
    process.env.ALICE_GLADOS_PIPER_DIR = dir;
    expect(gladosPiperDir()).toBeNull();
  });
});
