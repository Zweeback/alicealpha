// Who answers: 1) server /api/chat  2) free in-browser WebLLM (WebGPU)  3) prepared lines (clearly labelled).
import { PERSONAS } from './personas.js';
const WEBLLM_URL = 'https://esm.run/@mlc-ai/web-llm@0.2.89';
export const WEBLLM_MODELS = { f16: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', f32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC' };

export function clean(t) {
  return String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/[*_#>`~]/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/^\s*(Alice|Lisa|Lisa Elisa Cooper)\s*:\s*/i, '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 420);
}

export class Brain {
  constructor(personas = null) { this.personas = personas; this.serverDownUntil = 0; this.server = null; this.webllm = null; this.webllmState = 'off'; this.onState = null; }
  P(id) { return (this.personas || PERSONAS)[id] || { name: id, system: '', hint: '' }; }
  async probeHealth() {
    try {
      const r = await fetch('/api/health', { cache: 'no-store' }); const h = await r.json();
      this.server = { operational: !!(h.chat?.operational || h.ollama), chat: !!h.chat?.operational, ollama: !!h.ollama, provider: h.chat?.operational ? h.chat.defaultProvider : h.ollama ? 'ollama:' + (h.ollamaModel || 'local') : null, revision: h.revision };
    } catch (e) { this.server = { operational: false }; }
    return this.server;
  }
  webgpu() { return typeof navigator !== 'undefined' && !!navigator.gpu; }
  async loadWebLLM(onProgress) {
    if (this.webllm) return this.webllm;
    if (!this.webgpu()) throw new Error('Kein WebGPU in diesem Browser');
    this.webllmState = 'loading'; this.onState && this.onState();
    try {
      const adapter = await navigator.gpu.requestAdapter();
      const f16 = adapter && adapter.features && adapter.features.has('shader-f16');
      const model = f16 ? WEBLLM_MODELS.f16 : WEBLLM_MODELS.f32;
      const lib = await import(/* @vite-ignore */ WEBLLM_URL);
      this.webllm = await lib.CreateMLCEngine(model, { initProgressCallback: (p) => onProgress && onProgress(p) });
      this.webllmModel = model; this.webllmState = 'ready';
      try { localStorage.setItem('twins.webllm', '1'); } catch (e) {}
    } catch (e) { this.webllmState = 'error'; this.webllmError = String(e && e.message || e); throw e; }
    finally { this.onState && this.onState(); }
    return this.webllm;
  }
  // transcript: [{who:'user'|'alice'|'lisa', text}]
  messagesFor(id, transcript) {
    const out = [];
    for (const m of transcript.slice(-10)) {
      if (m.who === id) out.push({ role: 'assistant', content: m.text });
      else out.push({ role: 'user', content: `${m.who === 'user' ? 'Benjamin' : this.P(m.who).name}: ${m.text}` });
    }
    // merge consecutive user turns (some chat templates require alternation)
    const merged = [];
    for (const m of out) { const l = merged[merged.length - 1]; if (l && l.role === m.role) l.content += '\n' + m.content; else merged.push({ ...m }); }
    return merged;
  }
  async reply(id, transcript) {
    const P = this.P(id);
    const msgs = this.messagesFor(id, transcript);
    if (Date.now() > this.serverDownUntil) {
      const last = msgs[msgs.length - 1];
      const sMsgs = [...msgs.slice(0, -1), { role: 'user', content: `[${P.hint}]\n${last ? last.content : ''}` }];
      const endpoints = [];
      if (this.server?.chat !== false) endpoints.push(['/api/chat', { messages: sMsgs.slice(-12) }]);
      if (this.server?.ollama) endpoints.push(['/api/local/respond', {
        text: [P.system, ...sMsgs.map(m => m.role + ': ' + m.content)].join('\n').slice(-12000),
      }]);
      for (const [endpoint, body] of endpoints) {
        try {
          const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body), signal: AbortSignal.timeout(endpoint === '/api/chat' ? 25000 : 65000) });
          if (!r.ok) throw new Error('chat ' + r.status);
          const j = await r.json(); const text = clean(j.reply);
          if (text) {
            this.serverDownUntil = 0;
            return { text, source: 'server', provider: endpoint === '/api/local/respond' ? 'ollama:' + (j.model || 'local') : j.provider || null };
          }
          throw new Error('empty');
        } catch (e) { this.lastServerError = String(e && e.message || e); }
      }
      this.serverDownUntil = Date.now() + 60_000;
    }
    if (this.webllm) {
      const r = await this.webllm.chat.completions.create({ messages: [{ role: 'system', content: P.system }, ...msgs], max_tokens: 110, temperature: id === 'lisa' ? 0.9 : 0.75 });
      const text = clean(r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
      if (text) return { text, source: 'webllm', provider: this.webllmModel };
    }
    return null;   // caller uses a prepared line
  }
}
