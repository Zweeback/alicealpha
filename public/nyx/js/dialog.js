// Dialog-Orchestrator: lässt Nyx-A und Nyx-B abwechselnd reden, reagiert auf den Menschen und füttert Avatare, Licht und Untertitel.
// Die Texte kommen aus Brain (Regeln / HTTP / WebLLM), die Stimme aus Speech.
import { PERSONAS, otherOf } from './personas.js';
import { userPrompt } from './rules.js';
import { sleep } from './util.js';

/** Grobe Stimmung aus dem Text für den Gesichtsausdruck (Index in EXPR: 1 happy, 2 relaxed, 3 surprised, 4 smirk). */
export function moodFor(text, id) {
  const t = text.toLowerCase();
  if (/(haha|gern|bestens|fantastisch|freu|süß|lieb|beste)/.test(t)) return 1;
  if (/(dunkel|nacht|schatten|still|flüster|leise|träum|tod|angst)/.test(t)) return 2;
  if (/(\?|wow|endlich|mutig|oh\b|autsch|sprachlos)/.test(t)) return 3;
  return id === 'A' ? 4 : 2;
}

export class Conversation {
  /**
   * @param brain   Brain-Instanz (reply)
   * @param speech  createSpeech()
   * @param hooks   { active(): ['A','B'] sichtbare Sprecher, onStart(id,text,mode), onEnd(id), onUser(text), onLine(entry) }
   */
  constructor({ brain, speech, hooks }) {
    this.brain = brain; this.speech = speech; this.hooks = hooks;
    this.history = []; this.queue = []; this.running = false; this.paused = false;
    this.turns = 0; this.lastSpeaker = 'B'; this.idleSince = 0; this.cycles = 0;
  }
  start() { if (this.running) return; this.running = true; this.loop(); }
  stop() { this.running = false; this.speech.cancel(); }
  /** Text vom Menschen (Mikro oder Tastatur). Unterbricht das laufende Gespräch. */
  say(text) {
    text = (text || '').trim(); if (!text) return;
    this.queue.push(text); this.speech.cancel();
  }
  speakers() { const a = this.hooks.active().filter(k => PERSONAS[k]); return a.length ? a : []; }

  async line(id, replyHistory) {
    const persona = PERSONAS[id];
    let text; try { text = await this.brain.reply(replyHistory || this.history, persona); } catch (e) { text = '…'; }
    if (this.queue.length) return false;      // Mensch hat sich gemeldet, diese Zeile verwerfen
    const entry = { who: id, text }; this.history.push(entry); this.hooks.onLine && this.hooks.onLine(entry);
    this.lastSpeaker = id; this.turns++;
    this.hooks.onStart && this.hooks.onStart(id, text, 'pending');
    const mode = await this.speech.speak(id, text, m => this.hooks.onSpeaking && this.hooks.onSpeaking(id, text, m));
    this.hooks.onEnd && this.hooks.onEnd(id, mode);
    return mode !== 'cancel';
  }
  /** Wer antwortet zuerst? Namentlich Angesprochene, sonst die, die zuletzt nicht gesprochen hat. */
  responder(text, sp) {
    const t = text.toLowerCase();
    if (sp.includes('A') && /(nyx[- ]?a\b|silber|kopfh|weiße|weisse|blond)/.test(t)) return 'A';
    if (sp.includes('B') && /(nyx[- ]?b\b|schwarz|dunkle)/.test(t)) return 'B';
    return sp.includes(otherOf(this.lastSpeaker)) ? otherOf(this.lastSpeaker) : sp[0];
  }
  async loop() {
    while (this.running) {
      const sp = this.speakers();
      if (this.paused || !sp.length) { await sleep(250); continue; }
      if (this.queue.length) {                       // 1. Mensch hat etwas gesagt
        const text = this.queue.shift(); this.history.push({ who: 'user', text });
        this.hooks.onUser && this.hooks.onUser(text); this.idleSince = 0; this.cycles = 0;
        await sleep(350);
        const first = this.responder(text, sp);
        await this.line(first);
        if (sp.length > 1 && !this.queue.length) { await sleep(450); await this.line(otherOf(first)); }
        continue;
      }
      // 2. Banter: A und B reden miteinander. Nach 3 Wechseln fragen sie den Menschen etwas.
      const first = sp.includes('A') && sp.includes('B') ? otherOf(this.lastSpeaker) : sp[0];
      this.cycles++;
      if (this.cycles % 4 === 0) {
        const askId = sp[(this.cycles / 4) % sp.length | 0] || sp[0];
        const text = userPrompt(askId); const entry = { who: askId, text }; this.history.push(entry); this.hooks.onLine && this.hooks.onLine(entry);
        this.lastSpeaker = askId; this.hooks.onStart && this.hooks.onStart(askId, text, 'pending');
        const mode = await this.speech.speak(askId, text, m => this.hooks.onSpeaking && this.hooks.onSpeaking(askId, text, m));
        this.hooks.onEnd && this.hooks.onEnd(askId, mode);
        for (let i = 0; i < 70 && !this.queue.length && this.running; i++) await sleep(100);   // 7 s auf den Menschen warten
        continue;
      }
      if (!(await this.line(first, this.cycles % 2 ? [] : this.history))) continue;   // ungerade Runden: neuer Aufhänger
      if (this.queue.length) continue;
      await sleep(600 + Math.random() * 500);
      if (sp.length > 1 && !this.queue.length) { await this.line(otherOf(first)); await sleep(1200 + Math.random() * 1500); }
      else await sleep(2500);
    }
  }
}
