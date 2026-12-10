import { describe, expect, it, vi, afterEach } from 'vitest';
import { Brain } from '../apps/twins/src/brain.js';
import { CallSession } from '../apps/twins/src/callSession.js';

afterEach(() => vi.unstubAllGlobals());
describe('Twins live dialog', () => {
  it('uses the existing local server when chat provider is unavailable', async () => {
    const fetch = vi.fn(async (url, opts) => {
      if (url === '/api/health') return { ok: true, json: async () => ({ chat: { operational: false }, ollama: true, ollamaModel: 'local-model' }) };
      if (url === '/api/local/respond') {
        expect(JSON.parse(opts.body).text).toContain('Hallo');
        return { ok: true, json: async () => ({ reply: 'Hallo zurück', model: 'local-model' }) };
      }
      throw new Error('unexpected endpoint ' + url);
    });
    vi.stubGlobal('fetch', fetch);
    const brain = new Brain();
    expect((await brain.probeHealth()).operational).toBe(true);
    expect(await brain.reply('alice', [{ who: 'user', text: 'Hallo' }])).toEqual({ text: 'Hallo zurück', source: 'server', provider: 'ollama:local-model' });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/health', '/api/local/respond']);
  });
  it('does not present a configured but failed provider as a real answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })));
    const brain = new Brain();
    expect(await brain.reply('alice', [{ who: 'user', text: 'Hallo' }])).toBeNull();
  });
});
describe('Call session lifecycle', () => {
  it('invalidates an old call and preserves mute state for the next call', () => {
    const session = new CallSession();
    const first = session.start();
    session.setMuted(true);
    expect(session.muted).toBe(true);
    session.end();
    expect(session.isCurrent(first)).toBe(false);
    const second = session.start();
    expect(session.isCurrent(first)).toBe(false);
    expect(session.isCurrent(second)).toBe(true);
    expect(session.muted).toBe(true);
  });
  it('never accepts a finished session', () => {
    const session = new CallSession();
    const first = session.start();
    session.end();
    expect(session.isCurrent(first)).toBe(false);
  });
});
