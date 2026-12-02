import { useEffect, useRef, useState, useCallback } from 'react';
import { ArScene } from './scene.js';
import { Voice } from '../voice.js';
import { Brain } from '../brain.js';
import { PERSONAS, GREETING, PREPARED } from './personas.js';
import { pathClearsBox, TABLE_BOX } from './scan/index.js';

const NAMES = { alice: 'Alice', sami: 'Sami Elisa Cooper' };
const SRC_LABEL = {
  prepared: 'vorbereiteter Satz, keine KI-Antwort',
  server: 'KI-Antwort (Server)',
  webllm: 'KI-Antwort (lokal im Browser)',
};

export default function App() {
  const stageRef = useRef(null), canvasRef = useRef(null), overlayRef = useRef(null);
  const R = useRef({});
  const [load, setLoad] = useState(0);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(null);
  const [cap, setCap] = useState({ alice: null, sami: null });
  const [speaking, setSpeaking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [selected, setSelected] = useState(null);
  const [placing, setPlacing] = useState('alice');
  const [placed, setPlaced] = useState({ alice: false, sami: false });
  const [xr, setXr] = useState({ supported: false, on: false, granted: [] });
  const [ai, setAi] = useState({ mode: 'pruefe', detail: '' });
  const [llmProg, setLlmProg] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [scan, setScan] = useState({ mode: 'idle', progress: 0, message: '', frames: 0, triangles: 0, seats: 0, ready: false, hasStored: false, saved: false });


  useEffect(() => {
    const scene = new ArScene(canvasRef.current, overlayRef.current);
    const voice = new Voice(scene), brain = new Brain(PERSONAS);
    R.current = { scene, voice, brain, transcript: [], prepIdx: 0 };
    scene.onProgress = (p) => setLoad(p);
    scene.onChange = () => {
      setPlaced({ alice: scene.twin('alice').placed, sami: scene.twin('sami').placed });
      setPlacing(scene.placing);
      setSelected(scene.selected);
      setXr((o) => ({ ...o, on: !!scene.xrSession, granted: scene.features.granted || [], supported: !!(scene.features.supported) }));
      if (scene.scan) setScan(scene.scan.status());
    };
    const ro = new ResizeObserver(() => {
      const r = stageRef.current.getBoundingClientRect();
      scene.resize(Math.round(r.width), Math.round(r.height), Math.min(window.devicePixelRatio || 1, 1.5));
    });
    ro.observe(stageRef.current);
    scene.load().then(async () => {
      setReady(true); window.__arReady = true;
      const q = new URLSearchParams(location.search);
      if (q.get('scan') === 'replay') {
        try {
          const st = await scene.runSyntheticScan();
          let idbError = null;
          try { await scene.scan.save(); } catch (e) { idbError = String(e && e.message || e); }
          const path = scene.scan.path(-1.4, 0.9, 1.3, 0.9) || scene.scan.path(-1.5, 0.2, 1.5, 0.2);
          const seat = scene.scan.sitNear(-1.0, -1.2);
          const snapA = scene.scan.snapToNav(-1.4, 0.9);
          const snapB = scene.scan.snapToNav(1.3, 0.9);
          window.__arScan = {
            ok: !!(st && st.triangles > 100 && st.seats >= 1 && path && path.length > 2 && pathClearsBox(path, TABLE_BOX)),
            ...st,
            floorY: scene.scan.nav && scene.scan.nav.floorY,
            snapA, snapB,
            pathPoints: path ? path.length : 0,
            pathClearsTable: pathClearsBox(path, TABLE_BOX),
            seat,
            idbError,
            vrmBytes: scene.vrmBytes,
          };
          setScan(scene.scan.status());
        } catch (e) {
          window.__arScan = { ok: false, error: String(e && e.message || e) };
        }
      }
    }).catch((e) => { setErr(String(e && e.message || e)); window.__arError = String(e); });

    scene.probeXr().then((p) => setXr((o) => ({ ...o, supported: !!p.immersiveAr, probe: p })));
    brain.probeHealth().then((h) => setAi(h.operational ? { mode: 'server', detail: h.provider || '' } : { mode: 'none', detail: brain.webgpu() ? 'webgpu' : 'nowebgpu' }));
    window.__ar = { scene, voice, brain, R };
    return () => { ro.disconnect(); scene.renderer.setAnimationLoop(null); scene.endXr(); };
  }, []);

  const speak = useCallback(async (id, line, source, provider) => {
    const { voice, scene } = R.current;
    voice.ensure(); voice.playDirect(true);
    const label = SRC_LABEL[source] + (provider && source !== 'prepared' ? ` · ${provider}` : '');
    setCap((c) => ({ ...c, [id]: { text: line.text, label, source } }));
    setSpeaking(id); scene.select(id);
    let buf = null;
    try {
      if (line.file) buf = await voice.prepared(line.file);
      else {
        voice.onPiperProgress = (p) => { if (p && p.total && p.loaded < p.total) setCap((c) => ({ ...c, [id]: { text: `Stimme wird einmalig geladen … ${Math.round(p.loaded / p.total * 100)} %`, label, source } })); };
        buf = await voice.synth(line.text);
        setCap((c) => ({ ...c, [id]: { text: line.text, label, source } }));
      }
    } catch (e) {
      window.__ttsError = String(e && e.message || e);
      setCap((c) => ({ ...c, [id]: { text: line.text + ' (Stimme konnte nicht geladen werden)', label, source } }));
      await new Promise((r) => setTimeout(r, 1600));
    }
    if (buf) await voice.play(id, buf);
    setSpeaking((s) => (s === id ? null : s));
    if (!R.current.keepSelected) scene.select(null);
    R.current.transcript.push({ who: id, text: line.text });
    window.__lastLines = [...(window.__lastLines || []), { id, text: line.text, source }].slice(-10);
  }, []);

  const greetIfNeeded = useCallback(async () => {
    const st = R.current;
    if (st.greeted || st.busy) return;
    st.greeted = true; st.busy = true; st.keepSelected = false; setBusy(true);
    try {
      if (st.scene.twin('alice').placed) await speak('alice', { file: GREETING.alice[0], text: GREETING.alice[1] }, 'prepared');
      if (st.scene.twin('sami').placed) await speak('sami', { file: GREETING.sami[0], text: GREETING.sami[1] }, 'prepared');
    } finally { st.busy = false; setBusy(false); }
  }, [speak]);

  useEffect(() => { if (placed.alice && placed.sami) greetIfNeeded(); }, [placed.alice, placed.sami, greetIfNeeded]);

  const turn = useCallback(async (userText, who) => {
    const st = R.current; if (st.busy) return; st.busy = true; setBusy(true);
    try {
      st.transcript.push({ who: 'user', text: userText });
      const prep = PREPARED[st.prepIdx++ % PREPARED.length];
      const order = who ? [who] : (st.keepSelected && st.scene.selected ? [st.scene.selected] : ['alice', 'sami']);
      st.keepSelected = false;
      for (const id of order) {
        if (!st.scene.twin(id).placed) continue;
        setCap((c) => ({ ...c, [id]: { text: '…', label: 'denkt nach', source: 'thinking' } }));
        let res = null;
        try { res = await st.brain.reply(id, st.transcript); } catch (e) { window.__brainError = String(e && e.message || e); }
        if (st.brain.serverDownUntil > Date.now() && ai.mode === 'server') setAi({ mode: 'none', detail: st.brain.webgpu() ? 'webgpu' : 'nowebgpu' });
        if (res) await speak(id, { text: res.text }, res.source, res.provider);
        else await speak(id, { file: prep[id][0], text: prep[id][1] }, 'prepared');
      }
    } finally { st.busy = false; setBusy(false); }
  }, [speak, ai.mode]);

  const onCanvasPointer = (e) => {
    if (!ready) return;
    const r = stageRef.current.getBoundingClientRect();
    R.current.scene.pointer(e.clientX - r.left, e.clientY - r.top, e.type === 'pointerup' ? 'up' : 'down');
  };

  const startXr = async () => {
    try {
      R.current.voice.ensure();
      const granted = await R.current.scene.startXr();
      setNote(granted && granted.length ? 'AR läuft. Features: ' + granted.join(', ') : 'AR läuft.');
      setXr((o) => ({ ...o, on: true, granted: granted || [] }));
    } catch (e) { setNote('AR startete nicht: ' + (e && e.message || e)); }
  };

  const toggleMic = () => {
    const st = R.current;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setNote('Spracheingabe gibt es in diesem Browser nicht. Schreib einfach.'); return; }
    if (listening) { try { st.rec.stop(); } catch (e) {} setListening(false); return; }
    const rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e) => {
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

  const startScan = async () => {
    const st = R.current.scene;
    if (xr.on) {
      const cam = st._cam();
      st.scan.startCapture({ x: cam.position.x, y: 0, z: cam.position.z });
      setNote('Raumscannen läuft. Geh langsam durch die Wohnung. Dann „Scan fertig“.');
    } else {
      setNote('Kein Tiefensensor — spiele eine Demo-Wohnung als Tiefen-Replay ab.');
      try {
        await st.runSyntheticScan();
        setNote('Demo-Wohnung steht. Die Avatare laufen um die Möbel und setzen sich auf Sitzflächen.');
      } catch (e) { setNote('Replay fehlgeschlagen: ' + (e && e.message || e)); }
    }
    setScan(st.scan.status());
  };
  const finishScan = () => {
    R.current.scene.scan.stopCapture();
    setScan(R.current.scene.scan.status());
  };
  const saveScan = async () => {
    try { await R.current.scene.scan.save(); setNote('Wohnung auf diesem Gerät gespeichert.'); }
    catch (e) { setNote('Speichern: ' + (e && e.message || e)); }
    setScan(R.current.scene.scan.status());
  };
  const loadScan = async () => {
    try {
      await R.current.scene.scan.load();
      R.current.scene._hideFakeForScan();
      setNote('Gespeicherte Wohnung geladen. „Referenz tippen“, dann denselben Punkt im Raum wählen.');
    } catch (e) { setNote('Laden: ' + (e && e.message || e)); }
    setScan(R.current.scene.scan.status());
  };
  const relocalize = () => {
    try { R.current.scene.scan.beginRelocalize(); setNote('Tippe den Referenzpunkt an.'); }
    catch (e) { setNote(String(e && e.message || e)); }
    setScan(R.current.scene.scan.status());
  };

  const downloadScan = () => {

    const txt = R.current.scene.exportScan();
    const blob = new Blob([txt], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'alice-ar-scan.xyz'; a.click();
    URL.revokeObjectURL(a.href);
  };

  const aiChip = ai.mode === 'server' ? `KI: Server${ai.detail ? ' · ' + ai.detail : ''}`
    : ai.mode === 'webllm' ? `KI: lokal · ${ai.detail}`
    : ai.mode === 'pruefe' ? 'KI: wird geprüft …' : 'Keine KI – vorbereitete Sätze';

  const hint = scan.mode === 'relocalize' ? 'Tippe den Referenzpunkt im Raum an, um die gespeicherte Wohnung auszurichten.'
    : scan.mode === 'capturing' ? (scan.message || 'Geh langsam durch den Raum, damit Tiefe und Pose verschmelzen.')
    : !placed.alice && !placed.sami
    ? (xr.on ? 'Tippe auf den Boden, um Alice zu platzieren.' : 'Klicke auf den Boden, um Alice zu platzieren (oder „Beide platzieren“).')
    : !placed.sami ? (xr.on ? 'Tippe noch einmal, um Sami zu platzieren.' : 'Klicke noch einmal, um Sami zu platzieren.')
    : selected ? `${NAMES[selected]} ist angesprochen. Schreib oder sprich.` : 'Tippe eine Figur an, um sie anzusprechen, oder schreib einfach.';

  return (
    <div className={`arapp ${xr.on ? 'xr' : ''}`} ref={overlayRef}>
      <header className="top">
        <div className="brand"><span className="iris" />Alice &amp; Sami · AR</div>
        <div className="chips">
          <span className="chip">{xr.on ? 'Pass-Through läuft' : xr.supported ? 'AR bereit' : 'Vorschau (kein AR-Gerät)'}</span>
          <span className="chip ai">{aiChip}</span>
          {scan.mode !== 'idle' && (
            <span className="chip scan">{scan.ready ? `Wohnung · ${scan.seats} Sitzflächen` : scan.message || `Scan ${Math.round((scan.progress || 0) * 100)} %`}</span>
          )}
        </div>
        <a className="back" href="/twins/">zum Anruf</a>
      </header>

      <main className="stage" ref={stageRef}
        onPointerDown={onCanvasPointer}
        onPointerUp={(e) => { const r = stageRef.current.getBoundingClientRect(); R.current.scene.pointer(e.clientX - r.left, e.clientY - r.top, 'up'); if (R.current.scene.selected) R.current.keepSelected = true; }}>
        <canvas ref={canvasRef} className="scene" />
        {['alice', 'sami'].map((id) => placed[id] && cap[id] && (
          <div key={id} className={`bubble ${id} ${speaking === id ? 'speaking' : ''} ${selected === id ? 'sel' : ''}`}>
            <div className="who">{NAMES[id]}</div>
            <div className="t">{cap[id].text}</div>
            <div className={`l ${cap[id].source}`}>{cap[id].label}</div>
          </div>
        ))}
        {!ready && (
          <div className="load">
            {err ? <p className="err">Konnte nicht laden: {err}</p> : (
              <div className="bar"><i style={{ width: `${Math.round(load * 100)}%` }} /><span>Avatare laden … {Math.round(load * 100)} %</span></div>
            )}
          </div>
        )}
      </main>

      <footer className="dock">
        <p className="hint">{hint}</p>
        <form className="say" onSubmit={submit} autoComplete="off">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? 'Ich höre zu …' : 'Schreib Alice oder Sami …'} aria-label="Nachricht" />
          <button type="submit" disabled={busy || !text.trim() || !placed.alice}>Senden</button>
        </form>
        <div className="controls">
          {xr.supported && !xr.on && <button className="ctl go" onClick={startXr} disabled={!ready}>AR starten</button>}
          {xr.on && <button className="ctl" onClick={() => R.current.scene.endXr()}>AR beenden</button>}
          {!placed.alice && <button className="ctl" onClick={() => R.current.scene.autoPlace()} disabled={!ready}>Beide platzieren</button>}
          <button className={`ctl ${listening ? 'on' : ''}`} onClick={toggleMic} disabled={!placed.alice}>Mikro</button>
          {scan.mode !== 'capturing' && <button className="ctl go" onClick={startScan} disabled={!ready}>{xr.on ? 'Raum scannen' : 'Wohnung (Demo-Scan)'}</button>}
          {scan.mode === 'capturing' && <button className="ctl go" onClick={finishScan}>Scan fertig</button>}
          {scan.ready && <button className="ctl" onClick={saveScan}>Wohnung merken</button>}
          {scan.hasStored && <button className="ctl" onClick={loadScan}>Wohnung laden</button>}
          {scan.ready && <button className={`ctl ${scan.mode === 'relocalize' ? 'on' : ''}`} onClick={relocalize}>Referenz tippen</button>}
          <button className="ctl" onClick={downloadScan} disabled={!ready}>Scan exportieren</button>
        </div>
        {(scan.mode === 'capturing' || scan.mode === 'building') && (
          <div className="scanbar"><i style={{ width: `${Math.round((scan.progress || 0) * 100)}%` }} /><span>{scan.message}</span></div>
        )}
        {ai.mode === 'none' && (
          <div className="llm">
            {llmProg ? <span>Lokale KI lädt: {Math.round(llmProg.p * 100)} % · {(llmProg.t || '').slice(0, 60)}</span>
              : ai.detail === 'webgpu' ? <button onClick={loadLLM}>Lokale KI laden (Qwen2.5 1.5B, ca. 1 GB, kostenlos)</button>
              : <span>Für die lokale KI braucht der Browser WebGPU. Bis dahin: vorbereitete Sätze.</span>}
          </div>
        )}
        {note && <div className="note" onClick={() => setNote('')}>{note}</div>}
        <p className="fine">WebXR · Pixel 9a (Chrome, ARCore, Tiefensensor) oder Quest 3. „Raum scannen“ fusioniert Tiefe und Posen zu einem Wohnungs-Mesh; die Avatare laufen darum, meiden Möbel und setzen sich auf Sitzflächen. Ohne Sensor gibt es ein Tiefen-Replay. Die VRM-Datei bleibt unverändert.</p>
      </footer>
    </div>
  );
}
