import { randomUUID } from "node:crypto";

export const MAX_PEOPLE = 6; // full-mesh WebRTC gets heavy beyond this

export class Room {
  constructor(id, { graceMs, onEmpty }) {
    Object.assign(this, { id, graceMs, onEmpty });
    this.startedAt = Date.now();
    this.people = new Map();
  }

  // ---- membership

  join(ws, name, state) {
    const p = { id: randomUUID(), token: randomUUID(), name, ws, state, queue: [], timer: null };
    const first = this.people.size === 0;
    if (first) this.startedAt = Date.now();
    this.people.set(p.id, p);
    if (!first) this.broadcast({ type: "notice", text: `${name} joined` }, p.id);
    this.welcome(p, false);
    this.roster();
    return p;
  }

  resume(ws, token) {
    const p = [...this.people.values()].find((x) => x.token === token);
    if (!p) return null;
    clearTimeout(p.timer);
    const old = p.ws;
    p.ws = ws;
    if (old && old !== ws) old.close(4001, "replaced");
    this.welcome(p, true);
    for (const m of p.queue.splice(0)) this.send(p, m);
    this.roster();
    return p;
  }

  /** The socket dropped: hold the seat for a while so a brief network loss does not end the call. */
  disconnected(p, ws) {
    if (p.ws !== ws || !this.people.has(p.id)) return;
    p.ws = null;
    p.timer = setTimeout(() => this.leave(p), this.graceMs);
    this.roster();
  }

  leave(p) {
    clearTimeout(p.timer);
    if (!this.people.delete(p.id)) return;
    if (this.people.size === 0) return this.onEmpty(this);
    this.broadcast({ type: "notice", text: `${p.name} left` });
    this.roster();
  }

  setState(p, state) {
    Object.assign(p.state, state);
    this.roster();
  }

  roster() {
    const people = [...this.people.values()].map((p) => ({ id: p.id, name: p.name, online: !!p.ws, ...p.state }));
    this.broadcast({ type: "roster", people });
  }

  say(p, text) {
    this.broadcast({ type: "message", from: p.id, name: p.name, text, at: Date.now() });
  }

  // ---- transport

  relay(from, to, data) {
    const target = this.people.get(to);
    if (!target) return;
    const msg = { type: "signal", from: from.id, data };
    if (target.ws) this.send(target, msg);
    else if (target.queue.length < 200) target.queue.push(msg);
  }

  welcome(p, resumed) {
    this.send(p, {
      type: "welcome",
      self: p.id,
      token: p.token,
      resumed,
      elapsed: Date.now() - this.startedAt,
      // A newcomer calls everyone already here; they answer.
      call: resumed ? [] : [...this.people.keys()].filter((id) => id !== p.id),
    });
  }

  send(p, msg) {
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg));
  }

  broadcast(msg, except) {
    for (const p of this.people.values()) if (p.id !== except) this.send(p, msg);
  }
}
