// Sprache: Ausgabe per speechSynthesis (zwei unterschiedliche deutsche Stimmen oder Pitches), Eingabe per SpeechRecognition (de-DE).
// Alles degradiert still: ohne Stimme läuft eine simulierte Sprechzeit (Lippen + Untertitel), ohne Mikro bleibt das Textfeld.
import { PERSONAS } from './personas.js';

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;

export function createSpeech({ onBoundary } = {}) {
  let voices = [], seq = 0, cancelCur = null, muted = false, unlocked = false;
  const loadVoices = () => { voices = synth ? synth.getVoices() : []; };
  if (synth) { loadVoices(); synth.addEventListener && synth.addEventListener('voiceschanged', loadVoices); }
  const german = () => voices.filter(v => /^de/i.test(v.lang));
  /** Zwei verschiedene Stimmen, wenn mehr als eine deutsche existiert, sonst gleiche Stimme mit anderem Pitch. */
  function voiceFor(id) {
    const de = german(); if (!de.length) return null;
    const pref = de.find(v => PERSONAS[id].voice.prefer.test(v.name));
    if (id === 'A') return pref || de[0];
    const a = voiceFor.cache.A || de[0];
    return de.find(v => v !== a && PERSONAS.B.voice.prefer.test(v.name)) || de.find(v => v !== a) || de[0];
  }
  voiceFor.cache = {};
  return {
    get supported() { return !!synth; },
    get voiceCount() { return german().length; },
    get muted() { return muted; }, set muted(v) { muted = !!v; if (v) this.cancel(); },
    /** Muss aus einer Nutzergeste kommen (Chrome blockiert sonst Sprache). */
    unlock() {
      if (!synth || unlocked) return; unlocked = true;
      try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch (e) { /* egal */ }
    },
    cancel() { if (synth) try { synth.cancel(); } catch (e) { /* egal */ } if (cancelCur) cancelCur(); },
    /** Spricht text als Persona. Löst auf, wenn fertig oder abgebrochen. onStart(mode) kommt, sobald die Sprechzeit beginnt. */
    speak(id, text, onStart) {
      this.cancel(); const mine = ++seq;
      return new Promise(resolve => {
        const est = Math.max(1400, text.length * 62 + 500);
        let done = false, started = false, tStart = 0, tSim = 0, tMax = 0;
        const finish = mode => { if (done) return; done = true; clearTimeout(tStart); clearTimeout(tSim); clearTimeout(tMax); if (seq === mine) cancelCur = null; resolve(mode); };
        cancelCur = () => finish('cancel');
        const begin = mode => { if (started) return; started = true; onStart && onStart(mode); };
        const simulate = () => { clearTimeout(tStart); begin('sim'); tSim = setTimeout(() => finish('sim'), est); };
        if (muted || !synth) { simulate(); return; }
        const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE';
        const v = voiceFor(id); if (v) { u.voice = v; voiceFor.cache[id] = v; u.lang = v.lang; }
        const two = german().length > 1;
        u.pitch = PERSONAS[id].voice.pitch * (two ? 0.85 : 1);   // bei echten Zweitstimmen den Pitch entschärfen u.rate = PERSONAS[id].voice.rate;
        u.onstart = () => { clearTimeout(tStart); begin('tts'); tMax = setTimeout(() => finish('timeout'), est * 2.5 + 3000); };
        u.onboundary = () => onBoundary && onBoundary(id);
        u.onend = () => finish('tts');
        u.onerror = () => { if (!started) simulate(); else finish('tts-error'); };
        tStart = setTimeout(() => { if (!started) { try { synth.cancel(); } catch (e) { /* egal */ } simulate(); } }, 1800);   // headless / keine Stimme
        try { synth.speak(u); } catch (e) { simulate(); }
      });
    },
  };
}

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
/** Mikrofon-Eingabe. start(cb) ruft cb({text, final}) bzw. cb({error}) und cb({state}) auf. */
export function createListener() {
  let rec = null, active = false;
  return {
    get supported() { return !!SR; },
    get active() { return active; },
    start(cb) {
      if (!SR) { cb({ error: 'nicht unterstützt' }); return false; }
      try {
        rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
        rec.onstart = () => { active = true; cb({ state: 'listening' }); };
        rec.onresult = e => { let t = '', fin = false; for (let i = e.resultIndex; i < e.results.length; i++) { t += e.results[i][0].transcript; if (e.results[i].isFinal) fin = true; } cb({ text: t.trim(), final: fin }); };
        rec.onerror = e => { active = false; cb({ error: e.error || 'Fehler' }); };
        rec.onend = () => { active = false; cb({ state: 'idle' }); };
        rec.start(); return true;
      } catch (e) { active = false; cb({ error: String(e.message || e) }); return false; }
    },
    stop() { try { rec && rec.stop(); } catch (e) { /* egal */ } },
  };
}
