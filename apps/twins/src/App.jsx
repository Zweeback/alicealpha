import { useEffect, useRef, useState, useCallback } from 'react';
import { TwinsEngine } from './engine.js';
import { Voice } from './voice.js';
import { Brain } from './brain.js';
import { CallSession } from './callSession.js';
import { startLoopback } from './rtc.js';
import { GREETING, PREPARED } from './personas.js';

const NAMES = { alice: 'Alice', lisa: 'Lisa' };
const SRC_LABEL = {
  prepared: 'vorbereiteter Satz, keine KI-Antwort',
  server: 'KI-Antwort (Server)',
  webllm: 'KI-Antwort (lokal im Browser)',
};
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const Icon = {
  mic: (off) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>{off && <path d="M4 4l16 16"/>}</svg>,
  spk: (off) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9h4l5-4v14l-5-4H4z"/>{off ? <path d="M17 9l4 6M21 9l-4 6"/> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>}</svg>,
  cam: (off) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>{off && <path d="M3 3l18 18"/>}</svg>,
  end: () => <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 9c-2.6 0-5.1.5-7.4 1.5-.7.3-1.1 1-1 1.7l.3 2.2c.1.8.9 1.3 1.6 1.1l3-.9c.6-.2 1-.8.9-1.4l-.2-1.4c1.8-.5 3.8-.5 5.6 0l-.2 1.4c-.1.6.3 1.2.9 1.4l3 .9c.8.2 1.5-.3 1.6-1.1l.3-2.2c.1-.7-.3-1.4-1-1.7C17.1 9.5 14.6 9 12 9z"/></svg>,
  call: () => <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>,
};

export default function App() {
  const stageRef = useRef(null), canvasRef = useRef(null), videoRef = useRef(null), camRef = useRef(null), pipRef = useRef(null);
  const R = useRef({});   // engine, voice, brain, rtc, transcript, ...
  const [load, setLoad] = useState(0);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(null);
  const [phase, setPhase] = useState('lobby');
  const [secs, setSecs] = useState(0);
  const [layout, setLayout] = useState('row');
  const [cap, setCap] = useState({ alice: null, lisa: null });
  const [speaking, setSpeaking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [spkMuted, setSpkMuted] = useState(false);
  const [ar, setAr] = useState(false);
  const [rtc, setRtc] = useState({ on: false });
  const [ai, setAi] = useState({ mode: 'pruefe', detail: '' });
  const [llmProg, setLlmProg] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');

  // ---- engine boot ----
  useEffect(() => {
    const engine = new TwinsEngine(canvasRef.current);
    const voice = new Voice(engine), brain = new Brain();
    R.current = { engine, voice, brain, transcript: [], prepIdx: 0, session: new CallSession() };
    engine.onProgress = (p) => setLoad(p);
    const ro = new ResizeObserver(() => {
      const r = stageRef.current.getBoundingClientRect();
      const l = r.width / r.height < 0.95 ? 'col' : 'row';
      engine.setLayout(l); setLayout(l);
      engine.resize(Math.round(r.width), Math.round(r.height), Math.min(window.devicePixelRatio || 1, 1.5));
    });
    ro.observe(stageRef.current);
    engine.load().then(() => { setReady(true); window.__twinsReady = true; }).catch((e) => { setErr(String(e && e.message || e)); window.__twinsError = String(e); });
    brain.probeHealth().then((h) => setAi(h.operational ? { mode: 'server', detail: h.provider || '' } : { mode: 'none', detail: brain.webgpu() ? 'webgpu' : 'nowebgpu' }));
    window.__twins = { engine, voice, brain, R };
    return () => { ro.disconnect(); cancelAnimationFrame(engine.raf); };
  }, []);

  useEffect(() => { if (ar && pipRef.current && R.current.camStream) { pipRef.current.srcObject = R.current.camStream; pipRef.current.play().catch(() => {}); } }, [ar]);
  useEffect(() => { if (phase !== 'call') return; const t = setInterval(() => setSecs((s) => s + 1), 1000); return () => clearInterval(t); }, [phase]);
  useEffect(() => {
    if (phase !== 'call' || !rtc.on) return;
    const t = setInterval(async () => { const link = R.current.rtc; if (!link) return; const s = await link.stats().catch(() => null); if (!s || R.current.rtc !== link) return; window.__rtcStats = s; setRtc((o) => ({ ...o, s })); }, 1000);
    return () => clearInterval(t);
  }, [phase, rtc.on]);

  // ---- speaking ----
  const speak = useCallback(async (id, line, source, provider, callId = R.current.callId) => {
    const st = R.current; const { voice } = st;
    const current = () => st.session.isCurrent(callId);
    if (!current()) return;
    const label = SRC_LABEL[source] + (provider && source !== 'prepared' ? ` · ${provider}` : '');
    setCap((c) => ({ ...c, [id]: { text: line.text, label, source } }));
    setSpeaking(id);
    let buf = null;
    try {
      if (line.file) buf = await voice.prepared(line.file);
      else {
        voice.onPiperProgress = (p) => { if (current() && p && p.total && p.loaded < p.total) setCap((c) => ({ ...c, [id]: { text: `Stimme wird einmalig geladen … ${Math.round(p.loaded / p.total * 100)} %`, label, source } })); };
        buf = await voice.synth(line.text);
        if (!current()) return;
        setCap((c) => ({ ...c, [id]: { text: line.text, label, source } }));
      }
    } catch (e) {
      if (!current()) return;
      window.__ttsError = String(e && e.message || e);
      setCap((c) => ({ ...c, [id]: { text: line.text + ' (Stimme konnte nicht geladen werden)', label, source } }));
      await new Promise((r) => setTimeout(r, 1800));
    }
    if (!current()) return;
    if (buf) await voice.play(id, buf);
    if (!current()) return;
    setSpeaking((s) => (s === id ? null : s));
    R.current.transcript.push({ who: id, text: line.text });
    window.__lastLines = [...(window.__lastLines || []), { id, text: line.text, source }].slice(-10);
  }, []);

  const turn = useCallback(async (userText) => {
    const st = R.current; if (st.busy || !st.session.isCurrent(st.callId)) return; st.busy = true; setBusy(true);
    const myCall = st.callId;
    try {
      st.transcript.push({ who: 'user', text: userText });
      const prep = PREPARED[st.prepIdx++ % PREPARED.length];
      for (const id of ['alice', 'lisa']) {
        if (!st.session.isCurrent(myCall)) break;
        setCap((c) => ({ ...c, [id]: { text: '…', label: 'denkt nach', source: 'thinking' } }));
        let res = null;
        try { res = await st.brain.reply(id, st.transcript); } catch (e) { window.__brainError = String(e && e.message || e); }
        if (st.brain.serverDownUntil > Date.now() && ai.mode === 'server') setAi({ mode: 'none', detail: st.brain.webgpu() ? 'webgpu' : 'nowebgpu' });
        if (!st.session.isCurrent(myCall)) break;
        if (res) await speak(id, { text: res.text }, res.source, res.provider, myCall);
        else await speak(id, { file: prep[id][0], text: prep[id][1] }, 'prepared', undefined, myCall);
      }
    } finally { if (st.session.isCurrent(myCall)) { st.busy = false; setBusy(false); } }
  }, [speak, ai.mode]);

  // ---- call control ----
  const startCall = useCallback(async () => {
    const st = R.current; const { engine, voice } = st;
    voice.ensure();
    st.callId = st.session.start(); voice.mix.gain.value = st.session.muted ? 0 : 1; st.transcript = []; setSecs(0); setCap({ alice: null, lisa: null });
    setPhase('call');
    voice.playDirect(true);   // audible right away; switched to the WebRTC path once it really carries media
    setRtc({ on: false, connecting: true });
    const myCall = st.callId;
    (async () => {
      try {
        const stream = engine.canvas.captureStream(30);
        for (const t of voice.dest.stream.getAudioTracks()) stream.addTrack(t);
        const link = await startLoopback(stream);
        if (!st.session.isCurrent(myCall)) { link.close(); return; }
        st.rtc = link;
        const v = videoRef.current; v.srcObject = link.remote; v.muted = st.session.muted;
        try { await v.play(); } catch { v.muted = true; await v.play().catch(() => {}); }
        if (!st.session.isCurrent(myCall)) { link.close(); return; }   // never block the call on autoplay
        await new Promise((res) => { const t0 = Date.now(); const iv = setInterval(() => { if (v.videoWidth > 0 || Date.now() - t0 > 5000) { clearInterval(iv); res(); } }, 100); });
        if (!st.session.isCurrent(myCall)) { link.close(); return; }
        if (v.videoWidth > 0 && !v.muted) voice.playDirect(false);
        setRtc({ on: v.videoWidth > 0 }); window.__rtcOn = v.videoWidth > 0;
        if (!(v.videoWidth > 0)) { window.__rtcError = 'no-remote-frames'; setRtc({ on: false, error: 'keine Bilder' }); }
      } catch (e) {
        if (!st.session.isCurrent(myCall)) return;
        window.__rtcError = String(e && e.message || e);
        setRtc({ on: false, error: String(e && e.message || e) });
      }
    })();
    st.busy = true; setBusy(true);
    try {
      await speak('alice', { file: GREETING.alice[0], text: GREETING.alice[1] }, 'prepared', undefined, myCall);
      await speak('lisa', { file: GREETING.lisa[0], text: GREETING.lisa[1] }, 'prepared', undefined, myCall);
    } finally { if (st.session.isCurrent(myCall)) { st.busy = false; setBusy(false); } }
  }, [speak]);

  const endCall = useCallback(() => {
    const st = R.current; st.session.end(); st.busy = false; setBusy(false);
    st.voice.stop(); st.rtc && st.rtc.close(); st.rtc = null;
    if (st.rec) { try { st.rec.abort(); } catch (e) {} }
    if (ar) toggleAR();
    setRtc({ on: false }); setSpeaking(null); setListening(false); setPhase('ended');
  }, [ar]);   // eslint-disable-line

  const toggleSpk = () => {
    const v = videoRef.current, m = !R.current.session.muted; R.current.session.setMuted(m); setSpkMuted(m);
    if (v) v.muted = m || R.current.voice.direct; R.current.voice.mix && (R.current.voice.mix.gain.value = m ? 0 : 1);
  };

  async function toggleAR() {
    const st = R.current;
    if (st.camStream) {
      st.camStream.getTracks().forEach((t) => t.stop()); st.camStream = null; st.engine.setAR(null); setAr(false); return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false });
      st.camStream = s; camRef.current.srcObject = s; await camRef.current.play();
      st.engine.setAR(camRef.current); setAr(true);
    } catch (e) { setNote('Kamera nicht verfügbar: ' + (e && e.message || e)); }
  }

  const toggleMic = () => {
    const st = R.current;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setNote('Spracheingabe gibt es in diesem Browser nicht (Chrome/Edge können es). Schreib einfach.'); return; }
    if (listening) { try { st.rec.stop(); } catch (e) {} setListening(false); return; }
    const rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    const myCall = st.callId;
    rec.onresult = (e) => {
      if (!st.session.isCurrent(myCall)) return;
      let fin = '', tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
      setText(fin || tmp);
      if (fin.trim()) { setText(''); turn(fin.trim()); }
    };
    rec.onerror = (e) => { setNote('Mikro: ' + e.error); setListening(false); };
    rec.onend = () => setListening(false);
    st.rec = rec; rec.start(); setListening(true);
  };

  const loadLLM = async () => {
    const { brain } = R.current;
    try {
      setLlmProg({ p: 0, t: 'startet …' });
      await brain.loadWebLLM((p) => setLlmProg({ p: p.progress || 0, t: p.text || '' }));
      setLlmProg(null); setAi({ mode: 'webllm', detail: brain.webllmModel });
    } catch (e) { setLlmProg(null); setNote('Lokale KI ging nicht: ' + (e && e.message || e)); }
  };

  const submit = (e) => { e.preventDefault(); const v = text.trim(); if (!v || busy) return; setText(''); turn(v); };

  const aiChip = ai.mode === 'server' ? `KI: Server${ai.detail ? ' · ' + ai.detail : ''}`
    : ai.mode === 'webllm' ? `KI: lokal im Browser · ${ai.detail}`
    : ai.mode === 'pruefe' ? 'KI: wird geprüft …' : (layout === 'col' ? 'Keine KI – vorbereitete Sätze' : 'Keine KI verbunden – vorbereitete Sätze');
  const s = rtc.s;
  const rtcChip = rtc.on ? (s && s.width ? `WebRTC live · ${(s.codec || '').replace('video/', '')} · ${s.width}×${s.height} · ${Math.round(s.fps || 0)} fps${s.kbps ? ' · ' + (s.kbps / 1000).toFixed(1) + ' Mbit/s' : ''}` : 'WebRTC verbindet …')
    : rtc.connecting ? 'WebRTC verbindet …' : rtc.error ? `WebRTC nicht verbunden (${rtc.error}) · direktes Bild` : null;

  return (
    <div className={`app ${layout}`}>
      <header className="top">
        <div className="brand"><span className="iris" />Alice Twins</div>
        {phase === 'call' && <div className="timer"><i className="rec" />{fmt(secs)}</div>}
        <div className="chips">
          {rtcChip && <span className="chip" data-testid="rtc-chip">{rtcChip}</span>}
          <span className="chip ai">{aiChip}</span>
        </div>
      </header>

      <main className="stage" ref={stageRef}>
        <canvas ref={canvasRef} className="scene" />
        <video ref={videoRef} className={`remote ${rtc.on ? 'on' : ''}`} playsInline autoPlay />
        <video ref={camRef} className="camsrc" playsInline muted />
        <div className="tiles">
          {['alice', 'lisa'].map((id) => (
            <div key={id} className={`tile ${speaking === id ? 'speaking' : ''}`} data-twin={id}>
              <div className="name"><b>{NAMES[id]}</b>{id === 'lisa' && <span> Elisa Cooper</span>}{speaking === id && <i className="wave"><s /><s /><s /></i>}</div>
              {cap[id] && <div className={`cap ${cap[id].source}`}><div className="t">{cap[id].text}</div><div className="l">{cap[id].label}</div></div>}
            </div>
          ))}
        </div>
        {ar && <video ref={pipRef} className="pip" playsInline muted autoPlay />}
        {phase !== 'call' && (
          <div className="lobby">
            <div className="portal"><div className="blades" /></div>
            <h1>Alice Twins</h1>
            <p>{phase === 'ended' ? `Anruf beendet · ${fmt(secs)}` : 'Videoanruf mit Alice und Lisa'}</p>
            {err ? <p className="err">Konnte nicht laden: {err}</p> : !ready ? (
              <div className="bar"><i style={{ width: `${Math.round(load * 100)}%` }} /><span>Avatare laden … {Math.round(load * 100)} %</span></div>
            ) : (
              <button className="callbtn" onClick={startCall} aria-label="Anrufen">{Icon.call()}<span>{phase === 'ended' ? 'Neu anrufen' : 'Anrufen'}</span></button>
            )}
            <small>3D-Avatare im Browser · Bild und Ton laufen über eine echte WebRTC-Verbindung · Kamera bleibt aus, bis du AR einschaltest</small>
            <p className="arlink"><a href="/twins/ar/">Beide im echten Raum: AR-Vorschau (WebXR)</a></p>
          </div>
        )}
      </main>

      <footer className="dock">
        {phase === 'call' && (
          <>
            <form className="say" onSubmit={submit} autoComplete="off">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? 'Ich höre zu …' : 'Schreib den Twins …'} aria-label="Nachricht" />
              <button type="submit" disabled={busy || !text.trim()}>Senden</button>
            </form>
            <div className="controls">
              <button className={`ctl ${listening ? 'on' : ''}`} onClick={toggleMic} aria-label="Mikrofon">{Icon.mic(!listening)}<span>{listening ? 'Hört zu' : 'Mikro'}</span></button>
              <button className={`ctl ${spkMuted ? 'off' : ''}`} onClick={toggleSpk} aria-label="Ton">{Icon.spk(spkMuted)}<span>{spkMuted ? 'Stumm' : 'Ton'}</span></button>
              <button className={`ctl ${ar ? 'on' : ''}`} onClick={toggleAR} aria-label="AR-Kamera">{Icon.cam(!ar)}<span>AR</span></button>
              <button className="ctl end" onClick={endCall} aria-label="Auflegen">{Icon.end()}<span>Auflegen</span></button>
            </div>
            {ai.mode === 'none' && (
              <div className="llm">
                {llmProg ? <span>Lokale KI lädt: {Math.round(llmProg.p * 100)} % · {llmProg.t.slice(0, 60)}</span>
                  : ai.detail === 'webgpu' ? <button onClick={loadLLM}>{layout === 'col' ? 'Lokale KI laden (ca. 1 GB, kostenlos)' : 'Lokale KI laden (Qwen2.5 1.5B, ca. 1 GB, kostenlos, einmalig)'}</button>
                  : <span>Für die lokale KI braucht der Browser WebGPU (z. B. Chrome/Edge am PC). Bis dahin: vorbereitete Sätze.</span>}
              </div>
            )}
            {note && <div className="note" onClick={() => setNote('')}>{note}</div>}
          </>
        )}
      </footer>
    </div>
  );
}
