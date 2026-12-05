import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import { installLiveTelemetry } from '../server/liveTelemetry.js';

const token = 'test-only-not-a-real-secret-0123456789';
let server, dispose, reader;
async function setup(secret = token) {
  const app = express();
  dispose = installLiveTelemetry(app, { token: secret, intervalMs: 30 });
  app.post('/api/chat', express.json(), (_req, res) => res.status(201).json({ ok: true }));
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  return 'http://127.0.0.1:' + server.address().port;
}
const auth = { Authorization: 'Basic ' + Buffer.from('telemetry:' + token).toString('base64') };
afterEach(async () => {
  dispose?.();
  await reader?.cancel().catch(() => {});
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  reader = server = dispose = undefined;
});
async function eventsUntil(stream, predicate) {
  reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const events = [];
  const timeout = setTimeout(() => reader.cancel().catch(() => {}), 2500);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Expected SSE event not received');
      buffer += decoder.decode(value, { stream: true });
      let index;
      while ((index = buffer.indexOf('\n\n')) !== -1) {
        const part = buffer.slice(0, index); buffer = buffer.slice(index + 2);
        const data = part.split('\n').find(line => line.startsWith('data: '));
        if (data) events.push(JSON.parse(data.slice(6)));
      }
      if (predicate(events)) return events;
    }
  } finally { clearTimeout(timeout); }
}
describe('live telemetry', () => {
  it('fails closed without configuration', async () => {
    const base = await setup('');
    expect((await fetch(base + '/api/telemetry/stream')).status).toBe(404);
  });
  it('requires authentication and rejects a wrong password', async () => {
    const base = await setup();
    expect((await fetch(base + '/api/telemetry/stream')).status).toBe(401);
    expect((await fetch(base + '/telemetry', { headers: { Authorization: 'Basic ' + Buffer.from('telemetry:bad').toString('base64') } })).status).toBe(401);
  });
  it('streams measured process metrics and actual request completion without contents', async () => {
    const base = await setup();
    const response = await fetch(base + '/api/telemetry/stream', { headers: auth });
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const read = eventsUntil(response.body, events => events.some(e => e.kind === 'process') && events.some(e => e.kind === 'request'));
    await fetch(base + '/api/chat?private=SECRET_QUERY', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'SECRET_BODY' }) });
    const events = await read;
    const metric = events.find(e => e.kind === 'process');
    expect(metric.rss_bytes).toBeGreaterThan(0);
    expect(metric.cpu_cores).toBeGreaterThanOrEqual(0);
    const request = events.find(e => e.kind === 'request');
    expect(request.route).toBe('/api/chat');
    expect(request.status).toBe(201);
    expect(request.duration_ms).toBeGreaterThanOrEqual(0);
    expect(request.trace_id).toMatch(/^[a-f0-9-]{36}$/);
    expect(JSON.stringify(events)).not.toMatch(/SECRET_QUERY|SECRET_BODY/);
  });
});
