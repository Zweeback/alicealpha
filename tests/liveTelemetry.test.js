import { describe, it, expect } from 'vitest';
import { createTelemetry } from '../server/liveTelemetry.js';
import { EventEmitter } from 'node:events';

describe('BENTROPIE live telemetry', () => {
  it('records only bounded route and status metadata, never request content', () => {
    const t = createTelemetry();
    const res = new EventEmitter();
    res.statusCode = 503;
    const req = {path:'/api/chat',method:'POST',body:{text:'PRIVATE'},headers:{authorization:'PRIVATE'}};
    t.middleware(req,res,()=>{});
    res.emit('finish');
    const s = t.sample();
    expect(s.completed).toBe(1);
    expect(s.failed).toBe(1);
    expect(s.routes['/api/chat']).toBe(1);
    expect(JSON.stringify(s)).not.toContain('PRIVATE');
    expect(s.rssBytes).toBeGreaterThan(0);
    expect(s.source).toBe('alice-process');
  });
  it('ignores the dashboard and unknown routes', () => {
    const t = createTelemetry();
    for (const path of ['/bentropie/live','/api/bentropie/stream','/private-secret']) {
      const res = new EventEmitter(); res.statusCode=200;
      t.middleware({path,method:'GET'},res,()=>{}); res.emit('finish');
    }
    expect(t.sample().completed).toBe(0);
  });
  it('assigns a new sequence and timestamp to each actual sample', () => {
    const t = createTelemetry();
    const a=t.sample(),b=t.sample();
    expect(b.seq).toBe(a.seq+1);
    expect(Number.isFinite(Date.parse(b.utc))).toBe(true);
    expect(b.bootId).toBe(a.bootId);
  });
});
