// Formant lip-sync, copied unchanged from public/alice/index.html (PR157/158).
// ---- Lip sync (unchanged from the Alice lip-sync viewer) ----
const EPS3 = 10 ** -3, EPS4 = 10 ** -4, EPS9 = 10 ** -9, EPS12 = 10 ** -12;   // written as powers so linters don't flag the literals
const PROTOS = {            // female-voice vowel prototypes (Hz): [F1, F2]
  aa: [850, 1250],
  ee: [580, 2350],
  ih: [360, 2650],
  oh: [520, 950],
  ou: [370, 920],
};
const GAIN = { aa: 1.0, oh: 0.9, ee: 0.75, ih: 0.55, ou: 0.85 };   // max opening per shape

export class LipSync {
  constructor(opts = {}) {
    this.attack = opts.attack ?? 0.045;     // seconds (time constants)
    this.release = opts.release ?? 0.11;
    this.noiseFloor = 0;
    this._ring = new Float32Array(120).fill(1); this._ri = 0;   // ~2 s of per-frame loudness, for the noise floor
    this.peak = 0;
    this.out = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    this.volume = 0;
    this.f1 = 0; this.f2 = 0; this.voiced = false;
  }

  reset() { for (const k in this.out) this.out[k] = 0; this.volume = 0; }

  // frame: Float32Array (mono PCM, ~20-40 ms), sr: sample rate, dt: seconds since last call
  update(frame, sr, dt) {
    const { rms, f1, f2, voiced } = analyzeFrame(frame, sr);
    // noise floor = quietest frame of the last ~2 s; loudness reference follows the recent peak (auto gain)
    this._ring[this._ri++ % 120] = rms;
    let mn = 1; for (let i = 0; i < 120; i++) if (this._ring[i] < mn) mn = this._ring[i];
    this.noiseFloor = mn;
    this.peak = Math.max(rms, this.peak * Math.exp(-Math.max(dt, EPS3) / 4));
    const gate = Math.min(0.03, Math.max(0.006, mn * 2.5));
    const ref = Math.max(0.04, Math.min(0.15, this.peak * 0.8));
    let open = Math.max(0, Math.min(1, (rms - gate) / ref));
    open = Math.pow(open, 0.75);
    this.volume = open; this.f1 = f1; this.f2 = f2; this.voiced = voiced;

    const target = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 };
    if (open > 0.01) {
      let sum = 0;
      const w = {};
      for (const k in PROTOS) {
        const d1 = (Math.log(Math.max(f1, 150)) - Math.log(PROTOS[k][0])) / 0.2;
        const d2 = (Math.log(Math.max(f2, 400)) - Math.log(PROTOS[k][1])) / 0.26;
        w[k] = Math.exp(-0.5 * (d1 * d1 + d2 * d2));
        sum += w[k];
      }
      const voicedScale = voiced ? 1 : 0.45;           // fricatives / noise: smaller, ih-ish mouth
      for (const k in PROTOS) {
        const share = sum > EPS9 ? w[k] / sum : 0;
        target[k] = share * GAIN[k] * open * voicedScale;
      }
      if (!voiced) target.ih = Math.max(target.ih, 0.25 * open);
    }
    for (const k in target) {
      const tau = target[k] > this.out[k] ? this.attack : this.release;
      const a = 1 - Math.exp(-Math.max(dt, EPS3) / tau);
      this.out[k] += (target[k] - this.out[k]) * a;
    }
    return this.out;
  }
}

// ---------- DSP ----------
function analyzeFrame(x, sr) {
  const n = x.length;
  let e = 0;
  for (let i = 0; i < n; i++) e += x[i] * x[i];
  const rms = Math.sqrt(e / n);
  if (rms < EPS4) return { rms, f1: 0, f2: 0, voiced: false };

  // decimate to ~11 kHz with a box filter
  const dec = Math.max(1, Math.round(sr / 11025));
  const fs = sr / dec;
  const m = Math.floor(n / dec);
  const y = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    let s = 0;
    for (let j = 0; j < dec; j++) s += x[i * dec + j];
    y[i] = s / dec;
  }
  // pre-emphasis + hann
  const z = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const prev = i > 0 ? y[i - 1] : 0;
    z[i] = (y[i] - 0.97 * prev) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (m - 1)));
  }
  // autocorrelation
  const order = Math.min(14, 2 + Math.round(fs / 1000));
  const r = new Float64Array(order + 1);
  for (let k = 0; k <= order; k++) {
    let s = 0;
    for (let i = 0; i < m - k; i++) s += z[i] * z[i + k];
    r[k] = s;
  }
  if (r[0] < EPS9) return { rms, f1: 0, f2: 0, voiced: false };
  // periodicity (voicing) from the autocorrelation of the raw decimated signal, lag 2.5..12 ms
  const lo = Math.floor(fs * 0.0025), hi = Math.min(m - 1, Math.floor(fs * 0.012));
  let r0 = 0; for (let i = 0; i < m; i++) r0 += y[i] * y[i];
  let best = 0;
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0; for (let i = 0; i < m - lag; i++) s += y[i] * y[i + lag];
    if (s > best) best = s;
  }
  const voiced = r0 > 0 && best / r0 > 0.35;

  // Levinson-Durbin
  r[0] *= 1.0001;
  let a = new Float64Array(order + 1); a[0] = 1;
  let err = r[0];
  for (let i = 1; i <= order; i++) {
    let acc = r[i];
    for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
    const k = -acc / err;
    const na = a.slice();
    for (let j = 1; j < i; j++) na[j] = a[j] + k * a[i - j];
    na[i] = k;
    a = na;
    err *= (1 - k * k);
    if (err < EPS12) break;
  }
  // LPC magnitude spectrum on a grid, pick first two peaks
  const N = 220, f0 = 200, f1m = 3600;
  const mag = new Float64Array(N);
  for (let g = 0; g < N; g++) {
    const f = f0 + ((f1m - f0) * g) / (N - 1);
    const w = (2 * Math.PI * f) / fs;
    let re = 0, im = 0;
    for (let k = 0; k <= order; k++) { re += a[k] * Math.cos(w * k); im -= a[k] * Math.sin(w * k); }
    mag[g] = 1 / Math.sqrt(re * re + im * im + EPS12);
  }
  const peaks = [];
  for (let g = 1; g < N - 1; g++) {
    if (mag[g] > mag[g - 1] && mag[g] >= mag[g + 1]) peaks.push({ f: f0 + ((f1m - f0) * g) / (N - 1), m: mag[g] });
  }
  let F1 = 0, F2 = 0;
  const cand = peaks.filter(p => p.f > 250);
  if (cand.length) {
    F1 = cand[0].f;
    const next = cand.find(p => p.f > F1 + 250);
    F2 = next ? next.f : Math.min(F1 * 2.2, 2800);
  }
  return { rms, f1: F1, f2: F2, voiced };
}


const MOUTH = 0.9, MOUTH_MAX = 0.4;   // full-strength aa looks like a scream on this mesh
export function mixMouth(w) {
  const o = { aa: w.aa * 0.5, oh: w.oh + w.aa * 0.45, ou: w.ou, ee: w.ee * 0.7, ih: w.ih + w.ee * 0.2 };
  for (const k in o) o[k] = Math.min(MOUTH_MAX, o[k] * MOUTH);
  return o;
}
export const SHAPES = ['aa', 'ih', 'ou', 'ee', 'oh'];
