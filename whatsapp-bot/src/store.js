// Almacenamiento simple en un archivo JSON. Suficiente para pruebas y volumen bajo;
// para producción conviene pasar a SQLite/Postgres (misma interfaz).
import fs from 'node:fs';
import path from 'node:path';

const MAX_MESSAGES_PER_CHAT = 200;
const MAX_PROCESSED_IDS = 5000;

export class Store {
  constructor(file) {
    this.file = file;
    this.data = { chats: {}, knownNumbers: {}, processedIds: [] };
    if (file && fs.existsSync(file)) {
      this.data = { ...this.data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    }
    this._timer = null;
  }

  save() {
    if (!this.file) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), 200);
  }

  flush() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  chat(waId) {
    if (!this.data.chats[waId]) {
      this.data.chats[waId] = {
        messages: [],
        firstSeen: Date.now(),
        paused: null, // { until: ms|null, reason, at }
        handoff: null, // { reason, at }
        replies: [], // timestamps de respuestas del bot (rate limit)
      };
    }
    return this.data.chats[waId];
  }

  hasChat(waId) {
    return Boolean(this.data.chats[waId]);
  }

  addMessage(waId, role, text, meta = {}) {
    const c = this.chat(waId);
    c.messages.push({ role, text, ts: Date.now(), ...meta });
    if (c.messages.length > MAX_MESSAGES_PER_CHAT) c.messages.splice(0, c.messages.length - MAX_MESSAGES_PER_CHAT);
    this.save();
  }

  // Deduplicación de webhooks (Meta puede reenviar el mismo evento).
  seen(id) {
    if (!id) return false;
    if (this.data.processedIds.includes(id)) return true;
    this.data.processedIds.push(id);
    if (this.data.processedIds.length > MAX_PROCESSED_IDS) this.data.processedIds.shift();
    this.save();
    return false;
  }

  markKnown(waId, source) {
    if (!this.data.knownNumbers[waId]) {
      this.data.knownNumbers[waId] = { source, at: Date.now() };
      this.save();
    }
  }

  unmarkKnown(waId) {
    delete this.data.knownNumbers[waId];
    this.save();
  }

  isKnown(waId) {
    return Boolean(this.data.knownNumbers[waId]);
  }

  pause(waId, hours, reason) {
    const c = this.chat(waId);
    c.paused = { until: hours > 0 ? Date.now() + hours * 3600_000 : null, reason, at: Date.now() };
    this.save();
  }

  resume(waId) {
    const c = this.chat(waId);
    c.paused = null;
    c.handoff = null;
    this.save();
  }

  isPaused(waId) {
    const c = this.data.chats[waId];
    if (!c || !c.paused) return false;
    if (c.paused.until && c.paused.until < Date.now()) {
      c.paused = null;
      this.save();
      return false;
    }
    return true;
  }
}
