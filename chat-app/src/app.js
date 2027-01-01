import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Limiter, hashSecret, newToken, normalizeCode, sha256, verifySecret } from './security.js';
import { openStore, roleOf } from './store.js';

// scrypt hash of the default activation code; the code itself is deliberately not in the source.
const DEFAULT_CODE_HASH =
  '6b1b4bbc71773bf21fa2ca6ecf9c6491:0e823cbc0ab381dba224b6ffd49a25bae2e6d1023deedf3c840dd82351aacba6';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_BODY = 64 * 1024;
const MAX_TEXT = 8000;
const MAX_CHATS = 200;
const MAX_STREAMS = 10;
const PUBLIC_DIR = join(import.meta.dirname, '../public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
};

class HttpError extends Error {
  constructor(status, code, extra = {}) {
    super(code);
    Object.assign(this, { status, code, extra });
  }
}

export async function createApp({
  dbPath = ':memory:', appName = 'Orbi', hostPassword, codeHash = DEFAULT_CODE_HASH, trustProxy = false, ipHeader = 'x-forwarded-for',
} = {}) {
  const store = openStore(dbPath);

  // Without HOST_PASSWORD, generate one on first start and report it once.
  let generatedPassword = null;
  let passwordHash;
  if (hostPassword) {
    if (hostPassword.length < 10) throw new Error('HOST_PASSWORD must be at least 10 characters.');
    passwordHash = await hashSecret(hostPassword);
  } else {
    passwordHash = store.getSetting('host_password');
    if (!passwordHash) {
      generatedPassword = newToken().slice(0, 16);
      passwordHash = await hashSecret(generatedPassword);
      store.setSetting('host_password', passwordHash);
    }
  }

  const limits = {
    codeGuest: new Limiter(5, 15 * MINUTE),
    codeIp: new Limiter(20, 15 * MINUTE),
    login: new Limiter(10, 15 * MINUTE),
    session: new Limiter(60, 60 * MINUTE),
    send: new Limiter(40, MINUTE),
  };
  const limit = (limiter, key) => {
    const retryAfter = limiter.take(key);
    if (retryAfter) throw new HttpError(429, 'rate_limited', { retryAfter });
  };

  // ---------- live updates ----------
  const streams = new Set(); // { party, guestId, token, res }
  const streamsFor = (party, guestId) =>
    [...streams].filter((s) => s.party === party && (party === 'host' || s.guestId === guestId));
  const push = (party, guestId, event, data) => {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const s of streamsFor(party, guestId)) s.res.write(frame);
  };
  const isOnline = (party, guestId) => streamsFor(party, guestId).length > 0;
  const heartbeat = setInterval(() => {
    for (const s of streams) s.res.write(': ping\n\n');
  }, 20_000);
  heartbeat.unref();

  function announcePresence(party, guestId) {
    const online = isOnline(party, guestId);
    if (party === 'guest') return push('host', null, 'presence', { guestId, online });
    for (const id of new Set([...streams].filter((s) => s.party === 'guest').map((s) => s.guestId))) {
      push('guest', id, 'presence', { online });
    }
  }

  // ---------- what each side is allowed to see ----------
  const messageView = (m, party) => ({
    id: m.id, kind: m.kind, role: m.role, mine: m.sender === party, text: m.body, clientId: m.client_id, at: m.created_at,
  });
  const chatView = (c, party) => ({
    id: c.id, title: c.title, updatedAt: c.updated_at, unread: c.unread, role: roleOf(party, c),
    ...(party === 'host' && {
      guestId: c.guest_id, guestName: `Guest ${c.guest_id.slice(0, 4).toUpperCase()}`,
      preview: [...(c.preview ?? '')].slice(0, 90).join(''), online: isOnline('guest', c.guest_id),
    }),
  });
  const stateView = (actor) =>
    actor.party === 'guest'
      ? { role: roleOf('guest', store.guest(actor.guestId)), online: isOnline('host'),
          chats: store.guestChats(actor.guestId).map((c) => chatView(c, 'guest')) }
      : { chats: store.hostChats().map((c) => chatView(c, 'host')) };

  const publishMessage = (chatId, guestId, message) => {
    for (const party of ['guest', 'host']) {
      push(party, guestId, 'message', { chat: chatView(store.chat(chatId, party), party), message: messageView(message, party) });
    }
  };
  function switchRole(guestId, isAi, chatId) {
    const change = store.switchRole(guestId, isAi, chatId);
    if (!change) return null;
    const guest = store.guest(guestId);
    for (const party of ['guest', 'host']) push(party, guestId, 'role', { guestId, role: roleOf(party, guest) });
    publishMessage(change.chatId, guestId, change.message);
    return change.chatId;
  }

  // ---------- request helpers ----------
  const isHttps = (req) => Boolean(req.socket.encrypted) || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
  const ipOf = (req) =>
    (trustProxy && req.headers[ipHeader]?.split(',').at(-1).trim()) || req.socket.remoteAddress;
  const cookieOf = (req, name) =>
    req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const setCookie = (req, res, name, value, maxAgeMs) =>
    res.setHeader('Set-Cookie',
      `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs / 1000)}${isHttps(req) ? '; Secure' : ''}`);

  const json = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  async function readBody(req) {
    // Cross-site forms can't send JSON without a CORS preflight, which this server never approves.
    if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'json_required');
    const parts = [];
    let size = 0;
    for await (const part of req) {
      if ((size += part.length) > MAX_BODY) throw new HttpError(413, 'too_large');
      parts.push(part);
    }
    try {
      const body = JSON.parse(Buffer.concat(parts).toString() || '{}');
      if (body && typeof body === 'object') return body;
    } catch { /* handled below */ }
    throw new HttpError(400, 'bad_json');
  }

  function authenticate(req, party) {
    const token = cookieOf(req, party === 'host' ? 'host_sid' : 'sid');
    const hash = token && sha256(token);
    if (party === 'host') {
      if (hash && store.hostSession(hash)) return { party, token: hash };
    } else {
      const guest = hash && store.guestByToken(hash);
      if (guest) return { party, token: hash, guestId: guest.id };
    }
    throw new HttpError(401, 'signed_out');
  }
  function requireChat(actor, id) {
    const chat = store.chat(id, actor.party);
    if (!chat || (actor.party === 'guest' && chat.guest_id !== actor.guestId)) throw new HttpError(404, 'no_chat');
    return chat;
  }

  // ---------- routes available to both sides ----------
  function openStream(req, res, actor) {
    const mine = [...streams].filter((s) => s.token === actor.token);
    if (mine.length >= MAX_STREAMS) mine[0].res.end();
    res.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    const stream = { ...actor, res };
    const wasOnline = isOnline(actor.party, actor.guestId);
    streams.add(stream);
    if (!wasOnline) announcePresence(actor.party, actor.guestId);
    res.on('close', () => {
      streams.delete(stream);
      if (!isOnline(actor.party, actor.guestId)) announcePresence(actor.party, actor.guestId);
    });
  }

  async function sharedRoutes(req, res, url, path, actor) {
    const { party } = actor;
    const other = party === 'guest' ? 'host' : 'guest';
    const route = `${req.method} ${path}`;
    if (route === 'GET /state') return json(res, 200, stateView(actor));
    if (route === 'GET /events') return openStream(req, res, actor);

    const match = path.match(/^\/chats\/([\w-]{36})(?:\/(messages|typing|read))?$/);
    if (!match) throw new HttpError(404, 'not_found');
    const [, chatId, action] = match;
    const body = req.method === 'POST' ? await readBody(req) : null;
    const chat = requireChat(actor, chatId); // after the await, so the role below is current
    const role = roleOf(party, chat);

    switch (`${req.method} ${action ?? ''}`) {
      case 'DELETE ':
        store.deleteChat(chatId);
        for (const p of ['guest', 'host']) push(p, chat.guest_id, 'deleted', { chatId });
        return json(res, 200, {});
      case 'GET messages': {
        const before = Number(url.searchParams.get('before')) || undefined;
        const { rows, more } = store.messages(chatId, before);
        if (!before) store.markRead(chatId, party);
        return json(res, 200, { more, messages: rows.map((m) => messageView(m, party)) });
      }
      case 'POST read':
        store.markRead(chatId, party);
        return json(res, 200, {});
      case 'POST typing':
        push(other, chat.guest_id, 'typing', { chatId, typing: body.typing === true });
        return json(res, 200, {});
      case 'POST messages': {
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text || text.length > MAX_TEXT) throw new HttpError(400, 'bad_text');
        if (typeof body.clientId !== 'string' || !/^[\w-]{8,64}$/.test(body.clientId)) throw new HttpError(400, 'bad_client_id');
        // Someone who was writing as the AI when roles flipped must not have that text posted as the user.
        if (body.as !== role) throw new HttpError(409, 'role_changed', { role });
        if (party === 'guest') limit(limits.send, actor.guestId);
        const { message, duplicate } = store.addMessage(chatId, { sender: party, role, body: text, clientId: body.clientId });
        if (!duplicate) publishMessage(chatId, chat.guest_id, message);
        return json(res, 200, { message: messageView(message, party) });
      }
    }
    throw new HttpError(405, 'bad_method');
  }

  // ---------- guest-only ----------
  async function guestRoutes(req, res, url, path) {
    const route = `${req.method} ${path}`;
    if (route === 'POST /session') {
      await readBody(req);
      let actor;
      try {
        actor = authenticate(req, 'guest');
      } catch {
        limit(limits.session, ipOf(req));
        const token = newToken();
        actor = { party: 'guest', guestId: store.createGuest(sha256(token)).id };
        setCookie(req, res, 'sid', token, 365 * DAY);
      }
      return json(res, 200, stateView(actor));
    }
    const actor = authenticate(req, 'guest');
    if (route === 'POST /chats') {
      await readBody(req);
      if (store.chatCount(actor.guestId) >= MAX_CHATS) throw new HttpError(409, 'too_many_chats');
      return json(res, 200, { chat: chatView(store.chat(store.createChat(actor.guestId), 'guest'), 'guest') });
    }
    if (route === 'POST /access') {
      const { code, chatId } = await readBody(req);
      if (typeof code !== 'string' || !code || code.length > 128) throw new HttpError(403, 'bad_code');
      const ip = ipOf(req);
      limit(limits.codeIp, ip);
      limit(limits.codeGuest, actor.guestId);
      if (!(await verifySecret(normalizeCode(code), codeHash))) throw new HttpError(403, 'bad_code');
      limits.codeIp.refund(ip);
      limits.codeGuest.refund(actor.guestId);
      return json(res, 200, { role: 'ai', chatId: switchRole(actor.guestId, true, chatId) });
    }
    if (route === 'DELETE /access') {
      return json(res, 200, { role: 'user', chatId: switchRole(actor.guestId, false, url.searchParams.get('chat')) });
    }
    return sharedRoutes(req, res, url, path, actor);
  }

  // ---------- host-only ----------
  async function hostRoutes(req, res, url, path) {
    const route = `${req.method} ${path}`;
    if (route === 'POST /login') {
      const { password } = await readBody(req);
      const ip = ipOf(req);
      limit(limits.login, ip);
      if (typeof password !== 'string' || password.length > 256 || !(await verifySecret(password, passwordHash))) {
        throw new HttpError(403, 'bad_password');
      }
      limits.login.refund(ip);
      const token = newToken();
      store.createHostSession(sha256(token), Date.now() + 30 * DAY);
      setCookie(req, res, 'host_sid', token, 30 * DAY);
      return json(res, 200, {});
    }
    const actor = authenticate(req, 'host');
    if (route === 'POST /logout') {
      store.deleteHostSession(actor.token);
      for (const s of streams) if (s.token === actor.token) s.res.end();
      setCookie(req, res, 'host_sid', '', 0);
      return json(res, 200, {});
    }
    const reset = path.match(/^\/chats\/([\w-]{36})\/reset-role$/);
    if (reset && req.method === 'POST') {
      const chat = requireChat(actor, reset[1]);
      switchRole(chat.guest_id, false, chat.id);
      return json(res, 200, {});
    }
    return sharedRoutes(req, res, url, path, actor);
  }

  // ---------- static files, loaded once so request paths never reach the filesystem ----------
  const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const files = new Map();
  for (const name of readdirSync(PUBLIC_DIR)) {
    let content = readFileSync(join(PUBLIC_DIR, name));
    if (name.endsWith('.html')) content = content.toString().replaceAll('{{APP_NAME}}', escapeHtml(appName));
    if (name.endsWith('.webmanifest')) {
      content = content.toString().replaceAll('{{APP_NAME}}', JSON.stringify(appName).slice(1, -1));
    }
    files.set(`/${name}`, { content, type: TYPES[extname(name)] ?? 'application/octet-stream' });
  }
  files.set('/', files.get('/index.html'));
  files.set('/console', files.get('/console.html'));

  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      if (path === '/healthz') return json(res, 200, { ok: true });
      if (path.startsWith('/api/host/')) return await hostRoutes(req, res, url, path.slice(9));
      if (path.startsWith('/api/')) return await guestRoutes(req, res, url, path.slice(4));
      const file = files.get(path);
      if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) throw new HttpError(404, 'not_found');
      res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : file.content);
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      if (res.headersSent) return res.end();
      json(res, error.status ?? 500, { error: error.code && error.status ? error.code : 'server_error', ...error.extra });
    }
  });

  return {
    server,
    generatedPassword,
    async close() {
      clearInterval(heartbeat);
      for (const s of streams) s.res.end();
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      store.close();
    },
  };
}
