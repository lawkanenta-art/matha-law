import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

export const MAX_HUMANS = 6; // full-mesh WebRTC gets heavy beyond this
const AI_TURNS_PER_MINUTE = 20;
const MAX_LOG = 400;

const sha = (s) => createHash("sha256").update(s).digest();
const DEFAULT_CODE_HASH = Buffer.from("7cdd5e4cb0c9450fbf7d784d4a69420356b0325ba238c8d6feb4be023e6290e1", "hex");

/** Returns a checker. Only a digest is kept, so the code is never sent to, or stored in, the client. */
export function codeChecker(code) {
  const expected = code ? sha(code.trim().toUpperCase()) : DEFAULT_CODE_HASH;
  return (text) => timingSafeEqual(sha(text.trim().toUpperCase()), expected);
}

export class Room {
  constructor(id, { ai, aiName, isCode, graceMs, onEmpty }) {
    Object.assign(this, { id, ai, aiName, isCode, graceMs, onEmpty });
    this.startedAt = Date.now();
    this.people = new Map();
    this.log = []; // what the AI knows about the conversation
    this.swappedBy = null; // id of the person playing the AI, if any
    this.aiStatus = "listening";
    this.turn = null;
    this.turnTimes = [];
  }

  // ---- membership

  join(ws, name, state) {
    const p = { id: randomUUID(), token: randomUUID(), name, ws, state, queue: [], timer: null };
    const first = this.people.size === 0;
    if (first) this.startedAt = Date.now();
    this.people.set(p.id, p);
    // Roles can only be swapped one-to-one, so a guest is never misled about who is the AI.
    if (!first && this.swappedBy) this.setSwap(null);
    this.event(`${name} joined`);
    if (!first) this.broadcast({ type: "notice", text: `${name} joined` }, p.id);
    this.welcome(p, false);
    this.roster();
    if (first) this.schedule(900);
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
    if (this.people.size === 0) {
      this.stopTurn();
      this.swappedBy = null;
      this.log = [];
      this.onEmpty(this);
      return;
    }
    this.event(`${p.name} left`);
    this.broadcast({ type: "notice", text: `${p.name} left` });
    this.roster();
  }

  setState(p, state) {
    Object.assign(p.state, state);
    this.roster();
  }

  // ---- roles

  setSwap(p) {
    this.stopTurn();
    this.swappedBy = p?.id ?? null;
    this.event(
      p
        ? `roles swapped. ${p.name} now plays the AI and you play the human. Open with a question for them`
        : "roles are back to normal. You are the AI participant again",
    );
    this.roster();
  }

  roster() {
    const list = [
      { id: "ai", name: this.aiName, role: this.swappedBy ? "human" : "ai", status: this.aiStatus, mic: true },
      ...[...this.people.values()].map((p) => ({
        id: p.id,
        name: p.name,
        role: this.swappedBy === p.id ? "ai" : "human",
        online: !!p.ws,
        ...p.state,
      })),
    ];
    this.broadcast({ type: "roster", people: list });
  }

  // ---- conversation

  say(p, text, via) {
    if (via === "chat" && this.isCode(text)) {
      if (this.people.size > 1) {
        this.send(p, { type: "notice", text: "Not available while others are in the meeting" });
        return;
      }
      this.setSwap(this.swappedBy ? null : p);
      this.schedule(600);
      return;
    }
    const entry = { type: "message", id: randomUUID(), from: p.id, name: p.name, text, via, at: Date.now() };
    this.stopTurn();
    this.record(entry);
    this.broadcast(entry);
    if (this.isForAi(text)) this.schedule(via === "voice" ? 700 : 150);
  }

  /** One-to-one, everything is for the AI. In a group it waits to be addressed. */
  isForAi(text) {
    return this.people.size === 1 || text.toLowerCase().includes(this.aiName.toLowerCase()) || /\bAI\b/i.test(text);
  }

  event(text) {
    this.record({ type: "event", text });
  }

  record(entry) {
    this.log.push(entry);
    if (this.log.length > MAX_LOG) this.log.splice(0, this.log.length - MAX_LOG);
  }

  setAiStatus(status) {
    if (this.aiStatus === status) return;
    this.aiStatus = status;
    this.roster();
  }

  schedule(delay) {
    this.stopTurn();
    const turn = { abort: new AbortController(), text: "", id: randomUUID() };
    turn.timer = setTimeout(() => this.runTurn(turn), delay);
    this.turn = turn;
  }

  async runTurn(turn) {
    const now = Date.now();
    this.turnTimes = this.turnTimes.filter((t) => now - t < 60_000);
    if (this.turnTimes.length >= AI_TURNS_PER_MINUTE) {
      this.turn = null;
      this.broadcast({ type: "notice", text: `Give ${this.aiName} a moment to catch up` });
      return;
    }
    this.turnTimes.push(now);
    this.setAiStatus("thinking");
    try {
      const chunks = this.ai.reply({
        log: this.log.slice(),
        isSwapped: !!this.swappedBy,
        signal: turn.abort.signal,
      });
      for await (const delta of chunks) {
        if (this.turn !== turn) return;
        if (!turn.text) {
          this.broadcast({ type: "ai-start", id: turn.id, name: this.aiName, at: Date.now() });
          this.setAiStatus("speaking");
        }
        turn.text += delta;
        this.broadcast({ type: "ai-delta", id: turn.id, text: delta });
      }
      if (this.turn === turn) this.finishTurn(turn);
    } catch (err) {
      if (this.turn !== turn) return; // interrupted on purpose
      if (turn.text) this.broadcast({ type: "ai-end", id: turn.id, discard: true });
      this.turn = null;
      this.setAiStatus("listening");
      this.broadcast({ type: "notice", text: err.message, error: true });
    }
  }

  finishTurn(turn) {
    this.turn = null;
    if (turn.text) {
      this.record({ type: "message", id: turn.id, from: "ai", name: this.aiName, text: turn.text });
      this.broadcast({ type: "ai-end", id: turn.id });
    }
    this.setAiStatus("listening");
  }

  /** Someone spoke over the AI: keep what it already said and stop generating. */
  stopTurn() {
    const turn = this.turn;
    if (!turn) return;
    clearTimeout(turn.timer);
    this.finishTurn(turn);
    turn.abort.abort();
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
