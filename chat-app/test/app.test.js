import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { hashSecret } from '../src/security.js';

const CODE = 'TEST-CODE-123';
const PASSWORD = 'a-long-test-password';
let app, base;

before(async () => {
  app = await createApp({ hostPassword: PASSWORD, codeHash: await hashSecret(CODE), trustProxy: true });
  await new Promise((done) => app.server.listen(0, done));
  base = `http://localhost:${app.server.address().port}`;
});
after(() => app.close());

let nextIp = 1;
function client(prefix = '/api') {
  const ip = `10.0.0.${nextIp++}`;
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + prefix + path, {
      method,
      headers: { cookie, 'x-forwarded-for': ip, ...(method === 'POST' && { 'content-type': 'application/json' }) },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, headers: res.headers, ...(await res.json()) };
  };
  const send = (chatId, as, text, clientId = crypto.randomUUID()) =>
    call('POST', `/chats/${chatId}/messages`, { text, as, clientId });
  return { call, send, get cookie() { return cookie; }, ip };
}
async function guest() {
  const c = client();
  await c.call('POST', '/session');
  c.chatId = (await c.call('POST', '/chats')).chat.id;
  return c;
}
async function host() {
  const c = client('/api/host');
  assert.equal((await c.call('POST', '/login', { password: PASSWORD })).status, 200);
  return c;
}

test('normal mode: guest is the user, host is the AI', async () => {
  const [g, h] = [await guest(), await host()];
  await g.send(g.chatId, 'user', 'hello');
  await h.send(g.chatId, 'ai', 'hi there');
  const seen = (await g.call('GET', `/chats/${g.chatId}/messages`)).messages;
  assert.deepEqual(seen.map((m) => [m.role, m.mine, m.text]), [['user', true, 'hello'], ['ai', false, 'hi there']]);
  assert.ok(!JSON.stringify(seen).includes('host'), 'guest payload does not name the other side');
});

test('the code swaps both roles, keeps history, and can be reversed', async () => {
  const [g, h] = [await guest(), await host()];
  await g.send(g.chatId, 'user', 'before');
  const on = await g.call('POST', '/access', { code: ` ${CODE.toLowerCase().replace('-', '–')} `, chatId: g.chatId });
  assert.deepEqual([on.status, on.role, on.chatId], [200, 'ai', g.chatId]);

  const stale = await h.send(g.chatId, 'ai', 'written before the switch');
  assert.deepEqual([stale.status, stale.error, stale.role], [409, 'role_changed', 'user']);
  await h.send(g.chatId, 'user', 'question');
  await g.send(g.chatId, 'ai', 'answer');

  const view = async (c) => (await c.call('GET', `/chats/${g.chatId}/messages`)).messages.map((m) => [m.kind, m.role, m.mine]);
  assert.deepEqual(await view(g), [['text', 'user', true], ['event', 'ai', true], ['text', 'user', false], ['text', 'ai', true]]);
  assert.deepEqual(await view(h), [['text', 'user', false], ['event', 'ai', false], ['text', 'user', true], ['text', 'ai', false]]);

  await h.call('POST', `/chats/${g.chatId}/reset-role`);
  assert.equal((await g.call('GET', '/state')).role, 'user');
  assert.equal((await g.send(g.chatId, 'user', 'back to normal')).message.role, 'user');
});

test('activating with no chats creates one', async () => {
  const g = client();
  await g.call('POST', '/session');
  const { chatId } = await g.call('POST', '/access', { code: CODE });
  assert.equal((await g.call('GET', '/state')).chats[0].id, chatId);
});

test('wrong codes lock out after five tries, even in parallel and even for the right code', async () => {
  const g = await guest();
  const tries = await Promise.all(Array.from({ length: 12 }, () => g.call('POST', '/access', { code: 'nope-nope' })));
  assert.equal(tries.filter((r) => r.status === 403).length, 5);
  const locked = await g.call('POST', '/access', { code: CODE });
  assert.equal(locked.status, 429);
  assert.ok(locked.retryAfter > 0);
  assert.equal((await g.call('GET', '/state')).role, 'user');
});

test('a guest cannot claim a role, reach another chat, or use host routes', async () => {
  const [a, b] = [await guest(), await guest()];
  assert.equal((await a.send(a.chatId, 'ai', 'I am the AI')).status, 409);
  assert.equal((await a.send(b.chatId, 'user', 'x')).status, 404);
  assert.equal((await a.call('GET', `/chats/${b.chatId}/messages`)).status, 404);
  assert.equal((await a.call('DELETE', `/chats/${b.chatId}`)).status, 404);
  const res = await fetch(`${base}/api/host/state`, { headers: { cookie: a.cookie } });
  assert.equal(res.status, 401);
});

test('resending the same message stores it once', async () => {
  const g = await guest();
  const id = crypto.randomUUID();
  const first = await g.send(g.chatId, 'user', 'once', id);
  const again = await g.send(g.chatId, 'user', 'once', id);
  assert.equal(first.message.id, again.message.id);
  assert.equal((await g.call('GET', `/chats/${g.chatId}/messages`)).messages.length, 1);
});

test('host login rejects bad passwords and logout ends the session', async () => {
  const bad = client('/api/host');
  assert.equal((await bad.call('POST', '/login', { password: 'wrong' })).status, 403);
  const h = await host();
  const old = h.cookie;
  await h.call('POST', '/logout');
  assert.equal((await fetch(`${base}/api/host/state`, { headers: { cookie: old } })).status, 401);
});

test('live stream delivers messages, typing and role changes', async () => {
  const [g, h] = [await guest(), await host()];
  const res = await fetch(`${base}/api/events`, { headers: { cookie: g.cookie } });
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  await h.call('POST', `/chats/${g.chatId}/typing`, { typing: true });
  await h.send(g.chatId, 'ai', 'live');
  await g.call('POST', '/access', { code: CODE, chatId: g.chatId });
  let text = '';
  while (!text.includes('event: role')) text += (await reader.read()).value;
  assert.match(text, /event: typing[\s\S]*event: message[\s\S]*"text":"live"[\s\S]*event: role/);
  await reader.cancel();
});
