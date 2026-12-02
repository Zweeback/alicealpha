// Audio: one AudioContext, per-twin voice chain (pitch/rate + colour) -> analyser (lip-sync) -> call mix.
// The call mix is sent through WebRTC with the video; if WebRTC is not up it plays directly.
const PIPER_URL = 'https://esm.sh/@mintplex-labs/piper-tts-web@1.0.5?deps=onnxruntime-web@1.18.0';
const ORT_URL = 'https://esm.sh/onnxruntime-web@1.18.0/es2022/wasm.mjs';
const VOICE = 'de_DE-kerstin-low';
const BASE = import.meta.env.BASE_URL;

export const VOICE_STYLE = {
  alice: { rate: 1.05, lowpass: 9000, echo: 0.0 },
  lisa: { rate: 0.87, lowpass: 4600, echo: 0.2 },
  sami: { rate: 0.78, lowpass: 4000, echo: 0.16 },  // slower, lower, calm
};
const DEFAULT_STYLE = { rate: 1.0, lowpass: 8000, echo: 0.0 };

export class Voice {
  constructor(engine) { this.engine = engine; this.ac = null; this.cache = {}; this.piperP = null; this.token = 0; this.active = null; this.onPiperProgress = null; }
  ensure() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
    this.mix = ac.createGain(); this.mix.gain.value = 1;
    this.dest = ac.createMediaStreamDestination();
    this.mix.connect(this.dest);
    this.direct = false;
    this.chains = {};
    for (const t of this.engine.twins) {
      const st = VOICE_STYLE[t.id] || t.voice || DEFAULT_STYLE;
      const input = ac.createGain();
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = st.lowpass;
      const an = ac.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0;
      input.connect(lp); lp.connect(an); an.connect(this.mix);
      if (st.echo > 0) {
        const d = ac.createDelay(1); d.delayTime.value = 0.15; const fb = ac.createGain(); fb.gain.value = 0.28; const wet = ac.createGain(); wet.gain.value = st.echo;
        lp.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(this.mix);
      }
      t.analyser = an;
      this.chains[t.id] = { input, st };
    }
  }
  playDirect(on) {   // fallback when the WebRTC loopback is not running
    if (on && !this.direct) { this.mix.connect(this.ac.destination); this.direct = true; }
    if (!on && this.direct) { try { this.mix.disconnect(this.ac.destination); } catch (e) {} this.direct = false; }
  }
  stop() {
    this.token++;
    if (this.active) { try { this.active.src.stop(); } catch (e) {} this.active = null; }
    for (const t of this.engine.twins) t.speaking = false;
  }
  async prepared(name) {
    if (!this.cache[name]) this.cache[name] = fetch(`${BASE}audio/${name}.mp3`).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then((a) => this.ac.decodeAudioData(a)).catch((e) => { delete this.cache[name]; throw e; });
    return this.cache[name];
  }
  async patchOrt() {
    // eSpeak emits 'ç' as 'c' + U+0327; kerstin-low only knows 130 symbols -> drop unknown ids like native piper.
    const ort = await import(/* @vite-ignore */ ORT_URL);
    const P = ort.InferenceSession.prototype; if (P.__twPatched) return; P.__twPatched = true;
    const run0 = P.run;
    P.run = function (feeds, ...rest) {
      if (feeds && feeds.input && feeds.input_lengths && feeds.input.type === 'int64') {
        const d = feeds.input.data, keep = [];
        for (let i = 0; i < d.length; i++) { if (d[i] >= 130n) { if (i + 1 < d.length && d[i + 1] === 0n) i++; continue; } keep.push(d[i]); }
        if (keep.length !== d.length) {
          const a = BigInt64Array.from(keep);
          feeds = { ...feeds, input: new ort.Tensor('int64', a, [1, a.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(a.length)]), [1]) };
        }
      }
      return run0.call(this, feeds, ...rest);
    };
  }
  piper() {
    if (!this.piperP) this.piperP = (async () => {
      await this.patchOrt();
      const tts = await import(/* @vite-ignore */ PIPER_URL);
      return tts.TtsSession.create({ voiceId: VOICE, progress: (p) => this.onPiperProgress && this.onPiperProgress(p) });
    })().catch((e) => { this.piperP = null; throw e; });
    return this.piperP;
  }
  async synth(text) {
    const s = await this.piper();
    const blob = await s.predict(text);
    return this.ac.decodeAudioData(await blob.arrayBuffer());
  }
  // plays a buffer as twin `id`; resolves when finished (or interrupted)
  play(id, buf) {
    const my = this.token; const ch = this.chains[id];
    const twin = this.engine.twins.find((t) => t.id === id);
    return new Promise((resolve) => {
      if (my !== this.token) return resolve(false);
      const src = this.ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = ch.st.rate;
      src.connect(ch.input);
      this.active = { src, id }; twin.speaking = true;
      src.onended = () => { twin.speaking = false; if (this.active && this.active.src === src) this.active = null; resolve(true); };
      src.start();
    });
  }
}
