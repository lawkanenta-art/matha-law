// خادم محلي: يقرأ المشتركين والشات من يوتيوب ويرسل الأحداث لشاشة البث. لا يحتاج أي مكتبات.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

// ===== إعدادات تقدر تغيرها =====
const VISITOR_SECONDS = 120;   // مهلة الزائر قبل ما يطير
const MAX_VISITORS = 8;        // أقصى عدد زوار في السماء بنفس الوقت
const SEED_HOUSES = 12;        // بيوت آخر المشتركين عند أول تشغيل
const BLOCKED_WORDS = [];      // أي اسم فيه كلمة من هذي يظهر "ضيف"
const EVERY = { subs: 15, chat: 15, recheck: 20, count: 60, findLive: 30 }; // بالثواني
// ================================

const PORT = +process.env.PORT || 8787;
const API = process.env.YT_API || 'https://www.googleapis.com/youtube/v3/';
const TOKEN_URL = process.env.YT_TOKEN || 'https://oauth2.googleapis.com/token';
const DIR = process.env.DATA_DIR || __dirname;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const file = n => path.join(DIR, n);
const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const save = (n, v) => fs.writeFileSync(file(n), JSON.stringify(v), { mode: 0o600 });

const secretFile = fs.readdirSync(DIR).find(f => /^client_secret.*\.json$/.test(f));
const secret = secretFile && load(secretFile, {}).installed;
let token = load('token.json', null);
const db = load('village.json', { since: 0, houses: [], gone: {} });
const houses = new Map(db.houses.map(h => [h.id, h]));
const visitors = new Map();
let events = [], seq = 0, count = null, me = null, chatId = null, chatPage = '', pausedUntil = 0, status = '';
const session = crypto.randomUUID(), started = Date.now();

const persist = () => save('village.json', { since: db.since, houses: [...houses.values()], gone: db.gone });
const log = m => { if (m !== status) console.log(new Date().toLocaleTimeString('en-GB'), status = m); };
function emit(type, p) {
  events.push({ seq: ++seq, type, id: p.id, name: p.name });
  if (events.length > 300) events = events.slice(-300);
  console.log({ visit: 'زائر', house: 'بيت جديد', fly: 'طار', houseFly: 'طار البيت', stay: 'اشتراكه مخفي' }[type] + ':', p.name);
}
function clean(name) {
  const n = String(name || '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  if (!n || BLOCKED_WORDS.some(w => n.toLowerCase().includes(w.toLowerCase()))) return 'ضيف';
  const c = [...n];
  return c.length > 18 ? c.slice(0, 17).join('') + '…' : n;
}

async function tokenRequest(params) {
  const r = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams({
    client_id: secret.client_id, client_secret: secret.client_secret, ...params }) });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === 'invalid_grant') { token = null; log(`انتهى تسجيل الدخول. افتح http://127.0.0.1:${PORT}/login`); }
    throw new Error(j.error_description || j.error);
  }
  token = { ...token, ...j, expires: Date.now() + (j.expires_in - 60) * 1000 };
  save('token.json', token);
}
let refreshing;
async function yt(resource, params) {
  if (Date.now() > token.expires) {
    refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: token.refresh_token }).finally(() => refreshing = null);
    await refreshing;
  }
  const r = await fetch(API + resource + '?' + new URLSearchParams(params), {
    headers: { Authorization: 'Bearer ' + token.access_token }, signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  if (r.ok) return j;
  const e = new Error(j.error?.message || 'HTTP ' + r.status);
  e.reason = j.error?.errors?.[0]?.reason;
  if (e.reason === 'quotaExceeded') { pausedUntil = Date.now() + 30 * 60e3; log('خلصت حصة YouTube API لليوم. بحاول كل نصف ساعة.'); }
  throw e;
}

// true مشترك، false غير مشترك، null ما نقدر نعرف (اشتراكاته مخفية)
async function isSubscribed(id) {
  try {
    const j = await yt('subscriptions', { part: 'id', channelId: id, forChannelId: me });
    return j.items.length > 0;
  } catch (e) {
    if (['subscriptionForbidden', 'accountClosed', 'accountSuspended', 'subscriberNotFound'].includes(e.reason)) return null;
    throw e;
  }
}
function addHouse(id, name) {
  if (houses.has(id)) return;
  visitors.delete(id); delete db.gone[id];
  const h = { id, name }; houses.set(id, h); persist(); emit('house', h);
}

const jobs = {
  async subs() {
    const j = await yt('subscriptions', { part: 'snippet,subscriberSnippet', myRecentSubscribers: true, maxResults: 50 });
    const first = !db.since;
    if (first) db.since = Date.now();
    const fresh = j.items.filter((s, i) => {
      const at = Date.parse(s.snippet.publishedAt), id = s.subscriberSnippet.channelId;
      return first ? i < SEED_HOUSES : at > (db.gone[id] || db.since);
    });
    for (const s of fresh.reverse()) addHouse(s.subscriberSnippet.channelId, clean(s.subscriberSnippet.title));
    persist();
  },
  async count() {
    const c = (await yt('channels', { part: 'statistics', mine: true })).items?.[0];
    if (!c) throw new Error('هذا الحساب ما عنده قناة يوتيوب');
    me = c.id; count = +c.statistics.subscriberCount;
  },
  async findLive() {
    if (chatId) return;
    const j = await yt('liveBroadcasts', { part: 'snippet', broadcastStatus: 'active', broadcastType: 'all' });
    chatId = j.items[0]?.snippet.liveChatId || null; chatPage = '';
    log(chatId ? 'متصل بشات البث ✔' : 'متصل بالقناة ✔ ننتظر بداية البث…');
  },
  async chat() {
    if (!chatId || !me) return;
    let j;
    try { j = await yt('liveChatMessages', { part: 'snippet,authorDetails', liveChatId: chatId, maxResults: 200, ...(chatPage && { pageToken: chatPage }) }); }
    catch (e) { if (/^liveChat(Ended|NotFound|Disabled)$/.test(e.reason)) chatId = null; throw e; }
    chatPage = j.nextPageToken || '';
    for (const m of j.items) {
      const a = m.authorDetails;
      if (!a || a.isChatOwner || Date.parse(m.snippet.publishedAt) < started) continue;
      if (houses.has(a.channelId) || visitors.has(a.channelId) || visitors.size >= MAX_VISITORS) continue;
      const v = { id: a.channelId, name: clean(a.displayName), deadline: Date.now() + VISITOR_SECONDS * 1000 };
      visitors.set(v.id, v);
      const s = await isSubscribed(v.id).catch(() => false); // عند الخطأ نعيد الفحص قبل الطيران
      if (s) addHouse(v.id, v.name); else if (visitors.has(v.id)) emit('visit', v);
    }
  },
  async deadlines() {
    for (const v of [...visitors.values()]) {
      if (Date.now() < v.deadline) continue;
      let s;
      try { s = await isSubscribed(v.id); }
      catch (e) { if (Date.now() < pausedUntil || !token) return; log(`تنبيه: ${e.message}`); continue; } // لو فشل الفحص ما يطير
      if (!visitors.has(v.id)) continue;
      if (s) { addHouse(v.id, v.name); continue; }
      visitors.delete(v.id); emit(s === null ? 'stay' : 'fly', v);
    }
  },
  async recheck() { // هل أحد أصحاب البيوت ألغى اشتراكه؟
    if (!me || !houses.size) return;
    const [id, h] = houses.entries().next().value;
    const s = await isSubscribed(id);
    h.miss = s === false ? (h.miss || 0) + 1 : 0;
    if (h.miss === 1 && await isSubscribed(id) === false) h.miss = 2;
    houses.delete(id);
    if (h.miss >= 2) { db.gone[id] = Date.now(); emit('houseFly', h); }
    else houses.set(id, { id, name: h.name }); // ننقله لآخر الدور
    persist();
  },
};
function every(name, sec) {
  const run = async () => {
    if (token && Date.now() > pausedUntil) await jobs[name]().catch(e => { if (Date.now() > pausedUntil && token) log(`تنبيه (${name}): ${e.message}`); });
    setTimeout(run, sec * 1000);
  };
  run();
}

let login = null;
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT);
  const send = (code, type, body, h = {}) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...h }); res.end(body); };
  const html = (code, t) => send(code, 'text/html; charset=utf-8', `<body dir=rtl style="font:24px Tahoma;padding:60px">${t}`);
  if (![`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host)) return send(403, 'text/plain', 'forbidden');
  if (u.pathname === '/') return send(200, 'text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, 'index.html')));
  if (/^\/Tajawal-(Bold|Regular)\.ttf$/.test(u.pathname)) return send(200, 'font/ttf', fs.readFileSync(path.join(__dirname, '..', u.pathname)));
  if (u.pathname === '/state') {
    const since = +u.searchParams.get('since') || 0, same = u.searchParams.get('session') === session;
    const out = { session, seq, count, seconds: VISITOR_SECONDS };
    if (same) out.events = events.filter(e => e.seq > since);
    else Object.assign(out, { houses: [...houses.values()], visitors: [...visitors.values()].map(v => ({ id: v.id, name: v.name, left: (v.deadline - Date.now()) / 1000 })) });
    return send(200, 'application/json', JSON.stringify(out));
  }
  if (u.pathname === '/login') {
    if (!secret) return html(400, 'ما لقيت ملف client_secret.json في مجلد stream. شوف README.');
    login = { state: crypto.randomUUID(), verifier: crypto.randomBytes(48).toString('base64url') };
    return send(302, 'text/plain', '', { Location: 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: secret.client_id, redirect_uri: REDIRECT, response_type: 'code', access_type: 'offline', prompt: 'consent',
      scope: 'https://www.googleapis.com/auth/youtube.readonly', state: login.state,
      code_challenge: crypto.createHash('sha256').update(login.verifier).digest('base64url'), code_challenge_method: 'S256' }) });
  }
  if (u.pathname === '/callback') {
    if (!login || u.searchParams.get('state') !== login.state || !u.searchParams.get('code')) return html(400, 'ما اكتمل تسجيل الدخول. جرّب /login مرة ثانية.');
    const { verifier } = login; login = null;
    try {
      await tokenRequest({ grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: REDIRECT, code_verifier: verifier });
      log('تم تسجيل الدخول ✔'); return html(200, 'تم الربط ✔ تقدر تقفل هذي الصفحة.');
    } catch { return html(500, 'فشل الربط. جرّب /login مرة ثانية.'); }
  }
  send(404, 'text/plain', 'not found');
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`شاشة البث (حطها في OBS): http://127.0.0.1:${PORT}/\nتجربة بدون يوتيوب:       http://127.0.0.1:${PORT}/?demo`);
  if (!token) console.log(`لربط قناتك افتح:          http://127.0.0.1:${PORT}/login`);
  const k = +process.env.SPEED || 1;
  for (const n of ['count', 'findLive', 'subs', 'chat', 'recheck']) every(n, EVERY[n] / k);
  every('deadlines', 5 / k);
});
