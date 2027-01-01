import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { MAX_HUMANS, Room, codeChecker } from "./room.js";

const PUBLIC = new URL("../public/", import.meta.url);
const FILES = {
  "/": ["index.html", "text/html"],
  "/app.js": ["app.js", "text/javascript"],
  "/mesh.js": ["mesh.js", "text/javascript"],
  "/voice.js": ["voice.js", "text/javascript"],
  "/styles.css": ["styles.css", "text/css"],
  "/icon.svg": ["icon.svg", "image/svg+xml"],
};
const HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self'; connect-src 'self' ws: wss:; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'",
  "Permissions-Policy": "camera=(self), microphone=(self), display-capture=(self)",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-cache",
};
const MAX_ROOMS = 1000;
const ROOM_ID = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

const letters = (n) => Array.from({ length: n }, () => "abcdefghjkmnpqrstuvwxyz"[randomInt(23)]).join("");
const cleanText = (v, max) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "";

function cleanState(s) {
  const out = {};
  for (const k of ["mic", "cam", "screen"]) if (typeof s?.[k] === "boolean") out[k] = s[k];
  return out;
}

/** Sliding-window limiter. */
function limiter(max, ms) {
  let times = [];
  return () => {
    const now = Date.now();
    times = times.filter((t) => now - t < ms);
    return times.length < max && !!times.push(now);
  };
}

export function createApp({
  ai,
  aiName = "Claude",
  overrideCode,
  iceServers = [{ urls: "stun:stun.l.google.com:19302" }],
  graceMs = 20_000,
  emptyMs = 10 * 60_000,
}) {
  const rooms = new Map();
  const isCode = codeChecker(overrideCode);

  const expire = (room) => {
    clearTimeout(room.expiry);
    room.expiry = setTimeout(() => room.people.size || rooms.delete(room.id), emptyMs);
    room.expiry.unref();
  };

  function createRoom() {
    let id;
    do id = `${letters(3)}-${letters(4)}-${letters(3)}`;
    while (rooms.has(id));
    const room = new Room(id, { ai, aiName, isCode, graceMs, onEmpty: expire });
    rooms.set(id, room);
    expire(room);
    return room;
  }

  const server = createServer(async (req, res) => {
    const reply = (code, type, body) => {
      res.writeHead(code, { ...HEADERS, "Content-Type": `${type}; charset=utf-8` });
      res.end(body);
    };
    const json = (code, body) => reply(code, "application/json", JSON.stringify(body));
    try {
      const path = req.url.split("?")[0];
      if (path === "/api/meetings" && req.method === "POST") {
        if (rooms.size >= MAX_ROOMS) return json(503, { error: "No meetings are available right now" });
        return json(201, { id: createRoom().id });
      }
      if (req.method !== "GET" && req.method !== "HEAD") return json(405, { error: "Method not allowed" });
      if (path === "/healthz") return json(200, { ok: true });
      if (path === "/api/config") return json(200, { aiName, iceServers });
      if (path.startsWith("/api/meetings/")) {
        const found = rooms.has(path.slice("/api/meetings/".length));
        return json(found ? 200 : 404, { found });
      }
      const file = ROOM_ID.test(path.slice(3)) && path.startsWith("/m/") ? FILES["/"] : FILES[path];
      if (!file) return reply(404, "text/plain", "Not found");
      reply(200, file[1], await readFile(new URL(file[0], PUBLIC)));
    } catch (err) {
      console.error("[http]", err);
      if (!res.headersSent) json(500, { error: "Something went wrong" });
    }
  });

  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });

  wss.on("connection", (ws) => {
    let room = null;
    let me = null;
    const chatOk = limiter(12, 10_000);
    const signalOk = limiter(600, 10_000);
    const stateOk = limiter(40, 10_000);
    const fail = (text) => {
      ws.send(JSON.stringify({ type: "denied", text }));
      ws.close();
    };
    ws.alive = true;
    ws.on("pong", () => (ws.alive = true));
    ws.on("error", () => {});
    ws.on("close", () => me && room.disconnected(me, ws));

    ws.on("message", (raw) => {
      let m;
      try {
        m = JSON.parse(raw);
      } catch {
        return;
      }
      if (!m || typeof m !== "object") return;

      if (!me) {
        if (m.type !== "join") return;
        room = rooms.get(m.room);
        if (!room) return fail("This meeting has ended or the ID is wrong");
        if (typeof m.token === "string") me = room.resume(ws, m.token);
        if (me) return;
        const name = cleanText(m.name, 40).replace(/\s+/g, " ");
        if (!name) return fail("Enter your name to join");
        if (room.people.size >= MAX_HUMANS) return fail("This meeting is full");
        clearTimeout(room.expiry);
        me = room.join(ws, name, { mic: false, cam: false, screen: false, ...cleanState(m.state) });
        return;
      }

      switch (m.type) {
        case "state":
          if (stateOk()) room.setState(me, cleanState(m.state));
          break;
        case "say": {
          const text = cleanText(m.text, 2000);
          if (!text) break;
          if (chatOk()) room.say(me, text, m.via === "voice" ? "voice" : "chat");
          else room.send(me, { type: "notice", text: "You're sending messages too quickly", error: true });
          break;
        }
        case "signal":
          if (typeof m.to === "string" && m.data && typeof m.data === "object" && signalOk())
            room.relay(me, m.to, m.data);
          break;
        case "leave":
          room.leave(me);
          ws.close();
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 15_000);

  return {
    server,
    rooms,
    async close() {
      clearInterval(heartbeat);
      for (const r of rooms.values()) {
        r.stopTurn();
        clearTimeout(r.expiry);
        for (const p of r.people.values()) clearTimeout(p.timer);
        r.people.clear();
      }
      for (const ws of wss.clients) ws.terminate();
      await new Promise((done) => server.close(done));
    },
  };
}
