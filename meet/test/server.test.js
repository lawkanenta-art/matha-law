import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, test } from "node:test";
import WebSocket from "ws";
import { createApp } from "../server/app.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
});

async function start(opts = {}) {
  const app = createApp({ graceMs: 150, ...opts });
  app.server.listen(0);
  await once(app.server, "listening");
  cleanup.push(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const { id } = await (await fetch(`${base}/api/meetings`, { method: "POST" })).json();
  return { app, base, id };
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
  };
  c.send({ type: "join", room: ctx.id, name, ...extra });
  return c;
}
const is = (type) => (m) => m.type === type;

test("everyone sees who is here and what they say", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara", { state: { mic: true } });
  const b = await join(ctx, "Omar");
  await a.wait((m) => m.type === "roster" && m.people.length === 2);
  assert.deepEqual(a.seen.findLast(is("roster")).people.map((p) => [p.name, p.mic]), [["Sara", true], ["Omar", false]]);
  b.send({ type: "say", text: "hi" });
  for (const c of [a, b]) assert.equal((await c.wait(is("message"))).text, "hi");
  b.send({ type: "state", state: { cam: true, evil: 1 } });
  const r = await a.wait((m) => m.type === "roster" && m.people[1]?.cam);
  assert.ok(!("evil" in r.people[1]));
  b.send({ type: "leave" });
  await a.wait((m) => m.text === "Omar left");
});

test("someone who never comes back is removed", async () => {
  const ctx = await start();
  const a = await join(ctx, "Sara");
  const b = await join(ctx, "Omar");
  await b.wait(is("welcome"));
  b.ws.terminate();
  await a.wait((m) => m.text === "Omar left");
});

test("a meeting holds six people", async () => {
  const ctx = await start();
  for (let i = 0; i < 6; i++) await (await join(ctx, `P${i}`)).wait(is("welcome"));
  assert.match((await (await join(ctx, "Late")).wait(is("denied"))).text, /full/);
});

test("signals are relayed, and held through a short disconnect", async () => {
  const ctx = await start({ graceMs: 2000 });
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
  await z.wait(is("welcome"));
  await sleep(50);
  assert.equal(z.ws.readyState, 1);
  assert.equal((await fetch(`${ctx.base}/server/room.js`)).status, 404);
  assert.equal((await fetch(`${ctx.base}/..%2fserver/room.js`)).status, 404);
  assert.equal((await fetch(`${ctx.base}/m/${ctx.id}`)).status, 200);
});
