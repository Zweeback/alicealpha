import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const routes = new Set(['/api/chat', '/api/local/respond', '/api/tts', '/api/glados-tts', '/api/realtime/session', '/api/news/prepare', '/api/reliability/diagnose', '/api/health', '/mcp']);
const digest = value => createHash('sha256').update(value).digest();
const dashboard = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BENTROPIE LIVE</title><style>
:root{color-scheme:dark;font:16px system-ui;background:#10141c;color:#e3eaf5}body{max-width:900px;margin:24px auto;padding:16px}h1{font-size:clamp(24px,6vw,40px);margin:0}small{color:#9aa8be}#state{font-weight:bold;color:#f5c27b}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:20px 0}.tile{background:#1b2432;border:1px solid #354258;padding:16px;border-radius:12px}.value{font-size:25px;display:block;margin-top:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto;background:#1b2432;padding:14px;border-radius:12px}canvas{width:100%;height:140px;background:#1b2432;border-radius:12px}</style></head>
<body><h1>BENTROPIE LIVE</h1><p id="state">Verbinde …</p><small>Prozessmesswerte, keine Render-Plattformmetriken. UTC. Nur aktuelle Sitzung, keine Historie.</small><section class="grid"><div class="tile">RAM (RSS)<span class="value" id="ram">—</span></div><div class="tile">CPU (Kerne)<span class="value" id="cpu">—</span></div><div class="tile">Uptime (s)<span class="value" id="up">—</span></div><div class="tile">Messzeit UTC<span class="value" id="stamp">—</span></div></section><canvas id="graph" width="800" height="140" aria-label="RAM Messpunkte"></canvas><p><small>RAM-Verlauf, maximal 60 empfangene Punkte. Keine Interpolation über Verbindungsabbrüche.</small></p><h2>API-Ereignisse</h2><pre id="events">Noch keine empfangenen Ereignisse.</pre><script>
const by=id=>document.getElementById(id);let samples=[],events=[],last=0;const es=new EventSource('/api/telemetry/stream');
function stale(){by('state').textContent='GETRENNT / KEINE AKTUELLEN DATEN';for(const id of ['ram','cpu','up','stamp'])by(id).textContent='—';samples=[];draw();}
function draw(){const c=by('graph'),x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);if(!samples.length)return;const max=Math.max(1,...samples);x.strokeStyle='#52d6c7';x.beginPath();samples.forEach((v,i)=>{const a=10+i*(c.width-20)/59,b=c.height-10-v/max*(c.height-20);if(i===0)x.moveTo(a,b);else x.lineTo(a,b);});x.stroke();if(samples.length===1){x.fillStyle='#52d6c7';x.fillRect(8,c.height-12-samples[0]/max*(c.height-20),4,4);}}
es.onopen=()=>{last=0;by('state').textContent='VERBUNDEN / WARTE AUF MESSWERT';};
es.onerror=stale;
es.onmessage=e=>{const d=JSON.parse(e.data);if(d.kind==='hello'){samples=[];events=[];by('events').textContent='Noch keine empfangenen Ereignisse.';draw();}
if(d.kind==='process'){last=Date.now();by('state').textContent='LIVE / MESSWERT EMPFANGEN';by('ram').textContent=(d.rss_bytes/1048576).toFixed(2)+' MiB';by('cpu').textContent=d.cpu_cores.toFixed(5);by('up').textContent=d.uptime_s.toFixed(1);by('stamp').textContent=d.utc.slice(11,19);samples.push(d.rss_bytes);samples=samples.slice(-60);draw();}
if(d.kind==='request'){events.unshift([d.utc,d.route,d.status,d.duration_ms.toFixed(1)+' ms',d.trace_id].join(' | '));by('events').textContent=events.slice(0,30).join('\\n');events=events.slice(0,30);}};
setInterval(()=>{if(last&&Date.now()-last>15000)stale();},1000);
</script></body></html>`;

export function installLiveTelemetry(app, { token = process.env.BENTROPIE_LIVE_TOKEN ?? '', intervalMs = 5000 } = {}) {
  const enabled = typeof token === 'string' && Buffer.byteLength(token) >= 32;
  const clients = new Set();
  const instance_id = randomUUID();
  let timer, previousCpu = process.cpuUsage(), previousTime = performance.now(), disposed = false;
  function authenticate(req, res, next) {
    res.set('Cache-Control', 'no-store');
    if (!enabled || disposed) return res.sendStatus(404);
    const auth = req.get('authorization') ?? '';
    const expected = 'telemetry:' + token;
    let valid = false;
    if (auth.startsWith('Basic ') && auth.length < 8192) {
      const value = Buffer.from(auth.slice(6), 'base64').toString('utf8');
      valid = timingSafeEqual(digest(value), digest(expected));
    }
    if (!valid) { res.set('WWW-Authenticate', 'Basic realm="BENTROPIE", charset="UTF-8"'); return res.sendStatus(401); }
    return next();
  }
  function detach(res) {
    clients.delete(res);
    if (!clients.size && timer) { clearInterval(timer); timer = undefined; }
  }
  function send(res, event) {
    if (res.destroyed || res.writableEnded || !res.write('data: ' + JSON.stringify(event) + '\n\n')) {
      detach(res); res.destroy();
    }
  }
  function publish(event) {
    const record = { version: 1, utc: new Date().toISOString(), instance_id, ...event };
    for (const res of clients) send(res, record);
  }
  function sample() {
    const currentTime = performance.now(), currentCpu = process.cpuUsage();
    const elapsed = currentTime - previousTime;
    if (elapsed <= 0) return;
    const cpu_cores = ((currentCpu.user - previousCpu.user) + (currentCpu.system - previousCpu.system)) / (elapsed * 1000);
    previousCpu = currentCpu; previousTime = currentTime;
    publish({ kind: 'process', rss_bytes: process.memoryUsage().rss, cpu_cores, uptime_s: process.uptime() });
  }
  app.get('/telemetry', authenticate, (_req, res) => res.type('html').send(dashboard));
  app.get('/api/telemetry/stream', authenticate, (_req, res) => {
    if (clients.size >= 8) return res.sendStatus(503);
    res.set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    clients.add(res);
    res.on('close', () => detach(res));
    send(res, { version: 1, kind: 'hello', utc: new Date().toISOString(), instance_id });
    if (clients.size && !timer) {
      previousCpu = process.cpuUsage(); previousTime = performance.now();
      timer = setInterval(sample, Math.max(30, intervalMs));
      timer.unref();
    }
  });
  app.use((req, res, next) => {
    if (!enabled || disposed || !clients.size || !routes.has(req.path)) return next();
    const start = performance.now(), trace_id = randomUUID(), route = req.path;
    res.once('finish', () => publish({ kind: 'request', trace_id, route, status: res.statusCode, duration_ms: performance.now() - start }));
    return next();
  });
  return () => { disposed = true; if (timer) clearInterval(timer); timer = undefined; for (const res of clients) res.end(); clients.clear(); };
}
