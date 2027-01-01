import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { afterEach, test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import WebSocket from "ws";
import { createClaude, toMessages } from "../server/ai.js";
import { createApp } from "../server/app.js";

const CODE = "test-code-1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

async function start(reply, opts = {}) {
  const calls = [];
  const ai = {
    async *reply(ctx) {
      calls.push(ctx);
      yield* reply ? reply(ctx) : ["Hello ", "there."];
    },
  };
  const app = createApp({ ai, overrideCode: CODE, graceMs: 150, ...opts });
  app.server.listen(0);
  await once(app.server, "listening");
  cleanup.push(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const { id } = await (await fetch(`${base}/api/meetings`, { method: "POST" })).json();
  return { app, base, id, calls };
}

async function join(ctx, name, extra = {}) {
  const ws = new WebSocket(`${ctx.base.replace("http", "ws")}/ws`);
  const seen = [];
  ws.on("message", (d) => seen.push(JSON.parse(d)));
  await once(ws, "open");
  const c = {
    ws,
    seen,
    send: (m) => ws.send(JSON.stringify(m)),
    async wait(match, from = 0) {
      for (let i = 0; i < 300; i++) {
        const hit = seen.slice(from).find(match);
        if (hit) return hit;
        await sleep(10);
      }
      throw new Error(`timed out; saw ${JSON.stringify(seen.slice(from))}`);
    },
    roles: () => seen.findLast((m) => m.type === "roster").people.map((p) => p.role),
  };
  c.send({ type: "join", room: ctx.id, name, ...extra });
  return c;
}
const is = (type) => (m) => m.type === type;

test("the AI greets the first person and answers them", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara");
  await a.wait(is("ai-end"));
  assert.deepEqual(a.roles(), ["ai", "human"]);
  const from = a.seen.length;
  a.send({ type: "say", text: "hi", via: "chat" });
  await a.wait(is("ai-end"), from);
  assert.equal(ctx.calls[1].log.at(-1).text, "hi");
});

test("the access code swaps roles, is never echoed, and swaps back", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara");
  await a.wait(is("ai-end"));
  a.send({ type: "say", text: " TEST-code-1 ", via: "chat" });
  await a.wait((m) => m.type === "roster" && m.people[0].role === "human");
  assert.deepEqual(a.roles(), ["human", "ai"]);
  await a.wait(() => ctx.calls.length === 2);
  assert.equal(ctx.calls[1].isSwapped, true);
  a.send({ type: "say", text: CODE, via: "chat" });
  await a.wait(() => a.roles()[0] === "ai");
  assert.ok(!JSON.stringify(a.seen).toLowerCase().includes(CODE));
  assert.ok(!JSON.stringify(ctx.calls.map((c) => c.log)).toLowerCase().includes(CODE));
});

test("roles cannot be swapped around a guest", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara");
  await a.wait(is("welcome"));
  a.send({ type: "say", text: CODE, via: "chat" });
  await a.wait((m) => m.type === "roster" && m.people[0].role === "human");
  const b = await join(ctx, "Omar");
  await b.wait(is("roster"));
  assert.deepEqual(b.roles(), ["ai", "human", "human"]);
  b.send({ type: "say", text: CODE, via: "chat" });
  await b.wait(is("notice"));
  await sleep(30);
  assert.deepEqual(a.roles(), ["ai", "human", "human"]);
  assert.ok(!JSON.stringify(a.seen).includes(CODE));
});

test("in a group the AI answers only when addressed", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara");
  const b = await join(ctx, "Omar");
  await b.wait(is("roster"));
  await sleep(1000);
  const n = ctx.calls.length;
  a.send({ type: "say", text: "she said so", via: "chat" });
  await b.wait(is("message"));
  await sleep(250);
  assert.equal(ctx.calls.length, n);
  a.send({ type: "say", text: "claude, what do you think?", via: "chat" });
  await sleep(250);
  assert.equal(ctx.calls.length, n + 1);
});

test("speaking over the AI stops it and keeps what was heard", async () => {
  const ctx = await start(async function* ({ signal }) {
    yield "One";
    await sleep(400);
    signal.throwIfAborted();
    yield " two";
  });
  const a = await join(ctx, "Sara");
  await a.wait(is("ai-delta"));
  const from = a.seen.length;
  a.send({ type: "say", text: "wait", via: "chat" });
  await a.wait(is("ai-end"), from);
  await a.wait(is("ai-start"), from);
  assert.deepEqual(ctx.calls[1].log.slice(-2).map((e) => e.text), ["One", "wait"]);
  assert.ok(!a.seen.some((m) => m.text === " two" && m.id === a.seen.find(is("ai-start")).id));
});

test("signals are relayed, and held through a short disconnect", async () => {
  const ctx = await start(null, { graceMs: 2000 });
  const a = await join(ctx, "Sara");
  const wa = await a.wait(is("welcome"));
  const b = await join(ctx, "Omar");
  const wb = await b.wait(is("welcome"));
  assert.deepEqual(wb.call, [wa.self]);
  a.ws.terminate();
  await b.wait((m) => m.type === "roster" && m.people.some((p) => p.online === false));
  b.send({ type: "signal", to: wa.self, data: { ice: 1 } });
  await sleep(50);
  const a2 = await join(ctx, "Sara", { token: wa.token });
  assert.equal((await a2.wait(is("welcome"))).self, wa.self);
  assert.deepEqual(await a2.wait(is("signal")), { type: "signal", from: wb.self, data: { ice: 1 } });
});

test("bad meetings, names and payloads are refused", async () => {
  const ctx = await start();
  const x = await join({ ...ctx, id: "aaa-aaaa-aaa" }, "Sara");
  await x.wait(is("denied"));
  const y = await join(ctx, "  ");
  await y.wait(is("denied"));
  const z = await join(ctx, "Sara");
  z.ws.send("{nope");
  z.ws.send("null");
  z.send({ type: "signal", to: "nobody", data: {} });
  z.send({ type: "say", text: 5 });
  await z.wait(is("ai-end"));
  assert.equal((await fetch(`${ctx.base}/server/room.js`)).status, 404);
  assert.equal((await fetch(`${ctx.base}/..%2fserver/room.js`)).status, 404);
  assert.equal((await fetch(`${ctx.base}/m/${ctx.id}`)).status, 200);
});

test("the log maps to valid API messages", () => {
  const out = toMessages([
    { type: "message", from: "ai", text: "orphan" },
    { type: "event", text: "Sara joined" },
    { type: "message", from: "ai", text: "Hi" },
    { type: "message", from: "1", name: "Sara", text: "Hey" },
  ]);
  assert.deepEqual(out.map((m) => m.role), ["user", "assistant", "user"]);
  assert.equal(out[2].content, "Sara: Hey");
});

/** A local stand-in for the Messages API. */
async function fakeApi(handler) {
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    handler(JSON.parse(body), res);
  }).listen(0);
  await once(server, "listening");
  cleanup.push(() => server.close());
  return new Anthropic({ apiKey: "test", baseURL: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
}
const sse = (res, events) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  res.end();
};
const apiStream = (text, stop) => [
  { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } },
  { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
  { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
  { type: "content_block_stop", index: 0 },
  { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } },
  { type: "message_stop" },
];
const collect = async (client, isSwapped = false) => {
  let out = "";
  const log = [{ type: "event", text: "Sara joined" }];
  for await (const t of createClaude({ name: "Claude", client }).reply({ log, isSwapped, signal: new AbortController().signal })) out += t;
  return out;
};

test("Claude streams text, and its instructions follow the roles", async () => {
  const prompts = [];
  const client = await fakeApi((body, res) => {
    prompts.push(body.system);
    sse(res, apiStream("Hi Sara", "end_turn"));
  });
  assert.equal(await collect(client), "Hi Sara");
  await collect(client, true);
  assert.match(prompts[0], /You are the AI participant/);
  assert.match(prompts[1], /you play the human/);
});

test("refusals and credential errors become readable messages", async () => {
  const refusing = await fakeApi((_, res) => sse(res, apiStream("", "refusal")));
  await assert.rejects(collect(refusing), /can't help with that/);
  const denied = await fakeApi((_, res) => {
    res.writeHead(401, { "content-type": "application/json" });
    res.end('{"type":"error","error":{"type":"authentication_error","message":"bad key"}}');
  });
  await assert.rejects(collect(denied), /isn't connected/);
});
