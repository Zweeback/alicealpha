// A monotonically increasing generation prevents stale async work from crossing calls.
export class CallSession {
  constructor() { this.generation = 0; this.active = false; this.muted = false; }
  start() { this.active = true; return ++this.generation; }
  end() { this.active = false; ++this.generation; }
  isCurrent(id) { return this.active && id === this.generation; }
  setMuted(value) { this.muted = Boolean(value); }
}
