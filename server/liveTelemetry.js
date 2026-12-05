import { randomUUID } from 'node:crypto';

const ROUTES = new Set(['/api/health','/api/alice','/api/chat','/api/local/respond','/api/tts','/api/glados-tts','/api/realtime/session','/api/reliability','/mcp']);
const INTERVAL_MS = 2000;
const MAX_CLIENTS = 16;

export function createTelemetry() {
  const bootId = randomUUID();
  let seq=0, completed=0, failed=0;
  let previousCpu=process.cpuUsage(), previousTime=process.hrtime.bigint();
  const routes=Object.fromEntries([...ROUTES].map(route=>[route,0]));
  function middleware(req,res,next) {
    const route=req.path;
    if (ROUTES.has(route)) {
      res.once('finish',()=>{
        completed++;
        routes[route]++;
        if(res.statusCode>=400) failed++;
      });
    }
    next();
  }
  function sample() {
    const now=process.hrtime.bigint(), cpu=process.cpuUsage();
    const elapsedUs=Number(now-previousTime)/1000;
    const usedUs=cpu.user-previousCpu.user+cpu.system-previousCpu.system;
    previousCpu=cpu; previousTime=now;
    const mem=process.memoryUsage();
    return {schema:1,source:'alice-process',bootId,seq:++seq,utc:new Date().toISOString(),
      uptimeSeconds:process.uptime(),rssBytes:mem.rss,heapUsedBytes:mem.heapUsed,
      cpuCorePercent:elapsedUs>0?100*usedUs/elapsedUs:null,
      completed,failed,routes:{...routes}};
  }
  return {middleware,sample};
}

const PAGE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BENTROPIE LIVE</title><style>
:root{color-scheme:dark; font:15px system-ui; background:#0b1019;color:#e0e9fa}body{max-width:980px;margin:auto;padding:20px}h1{font-size:clamp(24px,5vw,36px);letter-spacing:.08em}p,small{color:#99a9c1}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}.panel{padding:16px;border:1px solid #29364b;border-radius:12px;background:#111a28}strong{font-size:25px;display:block;margin-top:8px;color:#75e3cf}canvas{width:100%;height:180px}pre{overflow:auto;white-space:pre-wrap}button{background:#75e3cf;color:#061a19;border:0;border-radius:8px;padding:12px;font-weight:bold}#status{color:#efb76e}#status.ok{color:#75e3cf}
</style></head><body><h1>BENTROPIE / LIVE</h1><p>ALICE Staging · tatsächliche Prozessmessungen · SSE · 2 Sekunden</p><p id="status" role="status">Verbinde …</p><div class="grid"><div class="panel">RAM RSS<strong id="rss">—</strong></div><div class="panel">CPU pro Kern<strong id="cpu">—</strong></div><div class="panel">API abgeschlossen<strong id="requests">—</strong></div><div class="panel">HTTP ≥ 400<strong id="failures">—</strong></div></div><div class="panel" style="margin-top:12px"><small>RAM RSS · letzte 120 empfangene Stichproben · Lücken werden nicht verbunden</small><canvas id="chart" width="900" height="180"></canvas><p id="stamp">Noch kein Messwert</p></div><div class="panel" style="margin-top:12px"><button id="probe">Staging-Health abrufen</button><p id="probeResult"></p><pre id="routes">Keine Daten</pre><small>Keine Chattexte, Nutzeridentitäten, Header oder Schlüssel. Keine Produktionsmessung. Prozesszähler werden beim Neustart zurückgesetzt. Keine dauerhafte Speicherung.</small></div><script>
const el=id=>document.getElementById(id);
let last=0,boot=null,seq=null,points=[];
function status(s,ok){el('status').textContent=s;el('status').className=ok?'ok':''}
function draw(){const c=el('chart'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);const valid=points.filter(Number.isFinite);if(!valid.length)return;const lo=0,hi=Math.max(1,...valid)*1.1;ctx.strokeStyle='#75e3cf';ctx.lineWidth=2;ctx.beginPath();let active=false;points.forEach((v,i)=>{if(!Number.isFinite(v)){active=false;return}const x=10+i*(c.width-20)/119,y=c.height-12-v/hi*(c.height-24);if(active)ctx.lineTo(x,y);else ctx.moveTo(x,y);active=true});ctx.stroke();ctx.fillStyle='#99a9c1';ctx.fillText(hi.toFixed(1)+' MiB',12,12)}
const es=new EventSource('/api/bentropie/stream');
es.addEventListener('sample',ev=>{let s;try{s=JSON.parse(ev.data)}catch{return}if(s.source!=='alice-process')return;if(boot!==s.bootId||seq!==null&&s.seq!==seq+1||last&&Date.now()-last>6000)points.push(null);boot=s.bootId;seq=s.seq;last=Date.now();points.push(s.rssBytes/1048576);points=points.slice(-120);draw();el('rss').textContent=(s.rssBytes/1048576).toFixed(2)+' MiB';el('cpu').textContent=s.cpuCorePercent===null?'—':s.cpuCorePercent.toFixed(3)+' %';el('requests').textContent=s.completed;el('failures').textContent=s.failed;el('stamp').textContent=s.utc+' · Sequenz '+s.seq+' · Boot '+s.bootId;el('routes').textContent=Object.entries(s.routes).map(([k,v])=>k+' : '+v).join(String.fromCharCode(10));status('LIVE · Messwert empfangen',true)});
es.onerror=()=>status('VERBINDUNG UNTERBROCHEN · Werte sind historisch',false);
setInterval(()=>{if(last&&Date.now()-last>6000)status('STALE · kein neuer Messwert',false)},1000);
el('probe').onclick=async()=>{try{const r=await fetch('/api/health',{cache:'no-store'});el('probeResult').textContent='Staging HTTP '+r.status+' · '+new Date().toISOString()}catch{el('probeResult').textContent='Staging nicht erreichbar'}};
</script></body></html>`;

export function installLiveTelemetry(app) {
  const t=createTelemetry();
  const clients=new Set();
  app.use(t.middleware);
  app.get('/bentropie/live',(_req,res)=>{
    res.set({'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});
    res.type('html').send(PAGE);
  });
  app.get('/api/bentropie/stream',(_req,res)=>{
    if(clients.size>=MAX_CLIENTS)return res.status(503).end();
    res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
    res.flushHeaders();
    clients.add(res);
    res.on('close',()=>clients.delete(res));
    res.on('error',()=>clients.delete(res));
    res.write('retry: 3000\\n\\n'.replaceAll('\\n','\n'));
  });
  const timer=setInterval(()=>{
    if(!clients.size)return;
    const s=t.sample();
    const frame='id: '+s.bootId+':'+s.seq+'\nevent: sample\ndata: '+JSON.stringify(s)+'\n\n';
    for(const res of clients) {
      if(res.destroyed||res.writableEnded||!res.write(frame)) {clients.delete(res);res.destroy();}
    }
  },INTERVAL_MS);
  timer.unref();
  return {close(){clearInterval(timer);for(const res of clients)res.end();clients.clear();}};
}
