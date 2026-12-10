// Pluggable brain: ein Interface, drei Backends.
//   backend.reply(history, persona) -> Promise<string>
//     history: [{ who: 'user' | 'A' | 'B', text }]   persona: Eintrag aus personas.js
// 1. rules   (Standard und Fallback, offline, instant)
// 2. http    (OpenAI-kompatibler Endpunkt oder Ollama /api/chat, z. B. http://localhost:8080/v1/chat/completions)
// 3. webllm  (Llama-3.2-1B q4f16 per WebGPU im Browser, wird erst per Knopfdruck geladen, ca. 1 GB)
import { PERSONAS, otherOf } from './personas.js';
import { rulesReply } from './rules.js';

export const WEBLLM_URL = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm';
export const WEBLLM_MODEL = 'Llama-3.2-1B-Instruct-q4f16_1-MLC';

// ---------- gemeinsame Helfer
/** History -> Chat-Nachrichten aus Sicht der Persona (eigene Zeilen = assistant, Rest = user). */
export function toMessages(history, persona) {
  const other = PERSONAS[otherOf(persona.id)];
  const msgs = [{ role: 'system', content: persona.system + `\nDeine Schwester heißt ${other.name}.` }];
  for (const h of history.slice(-10)) {
    const role = h.who === persona.id ? 'assistant' : 'user';
    const content = h.who === 'user' ? h.text : h.who === persona.id ? h.text : `${PERSONAS[h.who].name}: ${h.text}`;
    const prev = msgs[msgs.length - 1];
    if (prev.role === role && prev.role !== 'system') prev.content += '\n' + content; else msgs.push({ role, content });
  }
  const lastRole = msgs[msgs.length - 1].role;
  if (lastRole !== 'user') msgs.push({ role: 'user', content: '(Setze das Gespräch fort. Antworte kurz, höchstens 2 Sätze.)' });
  return msgs;
}
/** Antwort säubern: Rollenpräfix, Anführungszeichen, Regieanweisungen weg; maximal 2 Sätze. */
export function cleanReply(t) {
  t = String(t || '').replace(/^\s*Nyx(-[ABC])?\s*:\s*/i, '').replace(/\*[^*]*\*/g, '').replace(/["„“”]/g, '').replace(/\s+/g, ' ').trim();
  const parts = t.match(/[^.!?…]+[.!?…]*/g) || [t];
  t = parts.slice(0, 2).map(s => s.trim()).join(' ');
  return t.length > 240 ? t.slice(0, 237).replace(/\s+\S*$/, '') + '…' : t;
}

// ---------- 1. Regeln
export function createRulesBackend() {
  return { kind: 'rules', label: 'Regeln (lokal)', async reply(history, persona) { return rulesReply(history, persona); } };
}

// ---------- 2. HTTP (OpenAI-kompatibel oder Ollama)
export function createHttpBackend({ url, model = 'local', apiKey = '', timeoutMs = 25000 }) {
  const isOllama = /\/api\/chat\b/.test(url);
  return {
    kind: 'http', label: 'Server ' + url, url,
    async reply(history, persona) {
      const messages = toMessages(history, persona);
      const body = isOllama
        ? { model, messages, stream: false, options: { temperature: 0.9, num_predict: 90 } }
        : { model, messages, max_tokens: 90, temperature: 0.9, stream: false };
      const headers = { 'Content-Type': 'application/json' }; if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const j = await r.json();
        const text = isOllama ? j.message && j.message.content : j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (!text) throw new Error('leere Antwort');
        return text;
      } finally { clearTimeout(to); }
    },
  };
}

// ---------- 3. WebLLM (nur nach Knopfdruck laden)
export function createWebLLMBackend() {
  let engine = null, mod = null;
  const b = {
    kind: 'webllm', label: 'WebLLM Llama-3.2-1B', get ready() { return !!engine; },
    /** Nur das Modul importieren (kein Modell-Download). Gibt zurück, ob API und Modell-ID vorhanden sind. */
    async probe() {
      mod = mod || await import(WEBLLM_URL);
      const list = (mod.prebuiltAppConfig && mod.prebuiltAppConfig.model_list) || [];
      return { hasCreate: typeof mod.CreateMLCEngine === 'function', hasModel: list.some(m => m.model_id === WEBLLM_MODEL), models: list.length, webgpu: !!navigator.gpu };
    },
    /** Modell laden (ca. 1 GB, wird vom Browser gecacht). onProgress(frac 0..1, text) */
    async load(onProgress) {
      if (!navigator.gpu) throw new Error('WebGPU nicht verfügbar in diesem Browser');
      mod = mod || await import(WEBLLM_URL);
      engine = await mod.CreateMLCEngine(WEBLLM_MODEL, { initProgressCallback: r => onProgress && onProgress(r.progress || 0, r.text || '') });
    },
    async reply(history, persona) {
      if (!engine) throw new Error('WebLLM nicht geladen');
      const r = await engine.chat.completions.create({ messages: toMessages(history, persona), max_tokens: 90, temperature: 0.9 });
      return r.choices[0].message.content;
    },
  };
  return b;
}

// ---------- Brain: aktives Backend + automatischer Fallback auf Regeln
export class Brain {
  constructor({ onStatus } = {}) {
    this.rules = createRulesBackend(); this.http = null; this.webllm = createWebLLMBackend();
    this.kind = 'rules'; this.onStatus = onStatus || (() => {}); this.failures = 0;
  }
  get backend() { return this.kind === 'http' && this.http ? this.http : this.kind === 'webllm' && this.webllm.ready ? this.webllm : this.rules; }
  get label() { return this.backend.label; }
  configureHttp(url, model) { this.http = url ? createHttpBackend({ url, model: model || 'local' }) : null; }
  use(kind) { this.kind = kind; this.failures = 0; this.onStatus('Brain: ' + this.label); }
  async reply(history, persona) {
    const be = this.backend;
    if (be.kind === 'rules') return cleanReply(await be.reply(history, persona));
    try { const t = cleanReply(await be.reply(history, persona)); if (!t) throw new Error('leer'); this.failures = 0; return t; }
    catch (e) {
      this.failures++; this.onStatus(`${be.label} nicht erreichbar (${e.message || e}), nutze Regeln`);
      if (this.failures >= 3) { this.kind = 'rules'; this.onStatus('Brain zurück auf Regeln gestellt'); }
      return cleanReply(await this.rules.reply(history, persona));
    }
  }
}
