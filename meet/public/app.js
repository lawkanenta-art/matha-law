import { Mesh } from "./mesh.js";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const initial = (name) => ([...name.trim()][0] || "?").toUpperCase();

// ---- state

let config = { iceServers: [] };
let room = null;
let ws = null;
let self = null;
let token = null;
let inMeeting = false;
let retry = 0;
let retryTimer = 0;
let connectedOnce = false;
let startedAt = 0;
let people = [];
let panel = null;
let mesh = null;

const on = { mic: true, cam: true, screen: false };
const tracks = { mic: null, cam: null, screen: null };
const tiles = new Map();
const remote = new Map(); // participant id -> { mic, cam, screen } streams

// ---- screens

function show(id) {
  for (const s of ["home", "lobby", "left", "meeting"]) $(`#${s}`).hidden = s !== id;
}

function toast(text, error = false) {
  const t = el("p", error ? "error" : "", text);
  $("#toasts").append(t);
  while ($("#toasts").children.length > 3) $("#toasts").firstChild.remove();
  setTimeout(() => t.remove(), error ? 6000 : 3000);
}

async function route() {
  const id = location.pathname.match(/^\/m\/([a-z-]+)$/)?.[1];
  $$(".form-error").forEach((e) => (e.textContent = ""));
  if (!id) {
    stopMedia();
    document.title = "Parley";
    return show("home");
  }
  room = id;
  $$("[data-room]").forEach((e) => (e.textContent = id));
  document.title = `${id} · Parley`;
  show("lobby");
  drawControls();
  try {
    if ((await fetch(`/api/meetings/${id}`)).status === 404) return ended("This meeting has ended or the ID is wrong", false);
  } catch {}
  if (on.mic || on.cam) await startMedia();
}

function go(path) {
  history.pushState(null, "", path);
  route();
}

function ended(text, canRejoin = true) {
  teardown();
  $("#left-title").textContent = canRejoin ? "You left the meeting" : "Meeting not available";
  $("#left-text").textContent = text;
  $("#rejoin").hidden = !canRejoin;
  show("left");
}

// ---- local media

const AUDIO = { echoCancellation: true, noiseSuppression: true };
const VIDEO = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };

/** Measures your own microphone, so you can see it is picking you up. */
const meter = {
  ctx: null,
  listen(track) {
    this.source?.disconnect();
    this.source = null;
    if (!track) return;
    this.ctx ??= new AudioContext();
    this.analyser ??= new AnalyserNode(this.ctx, { fftSize: 512 });
    this.samples ??= new Float32Array(512);
    this.source = this.ctx.createMediaStreamSource(new MediaStream([track]));
    this.source.connect(this.analyser);
  },
  level() {
    if (!this.source) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    return Math.max(...this.samples);
  },
};

const mediaError = (e, what) =>
  e?.name === "NotAllowedError"
    ? `${what} access is blocked. Allow it in your browser settings.`
    : e?.name === "NotFoundError"
      ? `No ${what.toLowerCase()} found`
      : `${what} couldn't start`;

function setTrack(lane, track) {
  const old = tracks[lane];
  if (old && old !== track) {
    old.onended = null;
    old.stop();
  }
  tracks[lane] = track;
  // The device was unplugged, or the browser took it back.
  if (track && lane === "mic") track.onended = () => (setTrack("mic", null), setMic(false));
  if (track && lane === "cam") track.onended = () => setCam(false);
  if (lane === "mic") meter.listen(track);
  mesh?.setTrack(lane, track);
}

// Each lane counts its requests, so a slow permission prompt can't undo a later tap.
const requests = { mic: 0, cam: 0 };

// ---- telling people when they can't be heard, or can't hear

let micProblem = null; // null, "blocked", "missing", "browser" or "failed"
let micSlow = false;
let micSlowTimer = 0;
let soundBlocked = false;

// Browsers built into other apps usually can't use the microphone.
const IN_APP = /Snapchat|Instagram|FBAN|FBAV|FB_IAB|Messenger|TikTok|musical_ly|BytedanceWebview|Twitter|Line\//i.test(navigator.userAgent);
const ANDROID = /Android/.test(navigator.userAgent);

const micLive = () => on.mic && !!tracks.mic;

function noteMicError(e) {
  micProblem =
    IN_APP || !navigator.mediaDevices
      ? "browser"
      : e?.name === "NotAllowedError"
        ? "blocked"
        : e?.name === "NotFoundError"
          ? "missing"
          : "failed";
}

/** Watches for a permission prompt that is never answered, or never shown. */
function watchMic() {
  clearTimeout(micSlowTimer);
  micSlow = false;
  if (on.mic && !tracks.mic) micSlowTimer = setTimeout(() => { micSlow = on.mic && !tracks.mic; drawAlert(); }, 4000);
  drawAlert();
}

function drawAlert() {
  const openInChrome = ["Open in Chrome", () => (location.href = `intent://${location.host}${location.pathname}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;end`)];
  const copyLink = ["Copy link", () => copy(location.href, "Link copied. Paste it into your browser.")];
  const retry = ["Try again", () => setMic(true)];
  let view = null;
  if (soundBlocked && inMeeting) view = ["You can't hear the others yet", "Your browser is holding back the sound.", ["Turn on sound", playSound]];
  else if (micProblem === "browser" || (micSlow && IN_APP))
    view = ["Others can't hear you", `This app's built-in browser can't use the microphone. Open the meeting in ${ANDROID ? "Chrome" : "Safari or Chrome"}.`, ...(ANDROID ? [openInChrome] : []), copyLink];
  else if (micProblem === "blocked")
    view = ["Others can't hear you", "The microphone is blocked. Allow it in the settings for this site or app, then try again.", retry, copyLink];
  else if (micProblem === "missing") view = ["Others can't hear you", "No microphone was found.", retry];
  else if (micProblem === "failed") view = ["Others can't hear you", "The microphone couldn't start. Another app may be using it.", retry];
  else if (micSlow) view = ["Others can't hear you yet", "Allow the microphone when your phone asks.", retry, copyLink];

  const key = JSON.stringify(view);
  for (const box of $$(".alert")) {
    if (box.key === key) continue;
    box.key = key;
    box.hidden = !view;
    if (!view) continue;
    const [title, text, ...actions] = view;
    const row = el("div");
    for (const [label, run] of actions) {
      const b = el("button", "", label);
      b.type = "button";
      b.onclick = run;
      row.append(b);
    }
    box.replaceChildren(el("b", "", title), el("p", "", text), row);
  }
  if (inMeeting) layout();
}

function playSound() {
  soundBlocked = false;
  for (const t of tiles.values()) if (t.audio?.srcObject) play(t.audio);
  drawAlert();
}

function play(audio) {
  audio.play().catch((e) => {
    if (e.name !== "NotAllowedError") return; // replaced by a newer stream
    soundBlocked = true;
    drawAlert();
  });
}

/** Ask for both at once, so people see a single permission prompt. */
async function startMedia() {
  watchMic();
  if (on.mic && on.cam) {
    const mic = ++requests.mic;
    const cam = ++requests.cam;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: VIDEO });
      if (mic === requests.mic) setTrack("mic", s.getAudioTracks()[0]);
      else s.getAudioTracks()[0].stop();
      if (cam === requests.cam) setTrack("cam", s.getVideoTracks()[0]);
      else s.getVideoTracks()[0].stop();
      micProblem = null;
      return changed();
    } catch {
      // One of them is missing or blocked: try each alone.
      if (mic !== requests.mic || cam !== requests.cam) return;
    }
  }
  if (on.mic) await setMic(true);
  if (on.cam) await setCam(true);
}

/** Muting only silences the track, so unmuting is instant. */
async function setMic(want) {
  const req = ++requests.mic;
  on.mic = want;
  micProblem = null;
  watchMic();
  if (tracks.mic) tracks.mic.enabled = want;
  else if (want) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: AUDIO });
      if (req !== requests.mic) return s.getTracks().forEach((t) => t.stop());
      setTrack("mic", s.getAudioTracks()[0]);
    } catch (e) {
      if (req !== requests.mic) return;
      on.mic = false;
      noteMicError(e);
    }
  }
  changed();
}

async function setCam(want) {
  const req = ++requests.cam;
  on.cam = want;
  if (!want) setTrack("cam", null);
  else {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: VIDEO });
      if (req !== requests.cam) return s.getTracks().forEach((t) => t.stop());
      const track = s.getVideoTracks()[0];
      setTrack("cam", track);
    } catch (e) {
      if (req !== requests.cam) return;
      on.cam = false;
      if (micProblem !== "browser") toast(mediaError(e, "Camera"), true);
    }
  }
  changed();
}

async function toggleScreen() {
  if (on.screen) {
    on.screen = false;
    setTrack("screen", null);
    return changed();
  }
  // Android browsers may offer this and then always refuse.
  if (!navigator.mediaDevices?.getDisplayMedia || /Android/.test(navigator.userAgent)) return toast("Phones can't share their screen here. Use a computer.");
  try {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
    if (!inMeeting) return s.getTracks().forEach((t) => t.stop());
    const track = s.getVideoTracks()[0];
    setTrack("screen", track);
    track.onended = () => on.screen && toggleScreen();
    on.screen = true;
    changed();
  } catch (e) {
    if (e.name !== "NotAllowedError") toast("Screen sharing couldn't start", true);
  }
}

function stopMedia() {
  requests.mic++;
  requests.cam++;
  for (const lane of ["mic", "cam", "screen"]) setTrack(lane, null);
}

/** Something local changed: redraw and tell the others. */
function changed() {
  drawControls();
  watchMic();
  if (!inMeeting) return;
  send({ type: "state", state: { mic: micLive(), cam: on.cam, screen: on.screen } });
  drawPeople();
}

// ---- connection

function send(msg) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(msg));
  return ws?.readyState === 1;
}

function connect() {
  clearTimeout(retryTimer);
  const sock = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () =>
    send({
      type: "join",
      room,
      token,
      name: $("#name").value,
      state: { mic: micLive(), cam: on.cam, screen: on.screen },
    });
  sock.onmessage = (e) => sock === ws && receive(JSON.parse(e.data));
  sock.onclose = () => {
    if (sock !== ws || !inMeeting) return;
    if (retry === 0) toast(connectedOnce ? "Connection lost. Reconnecting…" : "Connecting…");
    if (retry >= 12) return ended("The connection was lost.");
    retryTimer = setTimeout(connect, Math.min(500 * 2 ** retry++, 5000));
  };
}

function receive(m) {
  switch (m.type) {
    case "welcome":
      if (!m.resumed) {
        mesh.closeAll();
        remote.clear();
      }
      if (retry && connectedOnce) toast("Reconnected");
      retry = 0;
      connectedOnce = true;
      self = m.self;
      token = m.token;
      startedAt = Date.now() - m.elapsed;
      for (const id of m.call) mesh.call(id);
      if (m.resumed) mesh.nudge();
      changed();
      break;
    case "roster":
      onRoster(m.people);
      break;
    case "message":
      addMessage(m, m.from === self);
      break;
    case "notice":
      toast(m.text, m.error);
      if (!m.error) addNote(m.text);
      break;
    case "signal":
      mesh.receive(m.from, m.data);
      break;
    case "denied":
      ended(m.text, false);
  }
}

function onRoster(next) {
  people = next;
  const ids = new Set(people.map((p) => p.id));
  for (const id of [...mesh.peers.keys()]) if (!ids.has(id)) mesh.close(id);
  for (const id of [...remote.keys()]) if (!ids.has(id)) remote.delete(id);
  drawPeople();
}

function say(text) {
  if (!send({ type: "say", text })) {
    toast("You're offline. Your message wasn't sent.", true);
    return false;
  }
  return true;
}

// ---- drawing

const LABELS = {
  mic: ["Mute microphone", "Unmute microphone"],
  cam: ["Turn off camera", "Turn on camera"],
  screen: ["Stop sharing your screen", "Share your screen"],
  chat: ["Close chat", "Open chat"],
  people: ["Close participants", "Show participants"],
};
const HAS_OFF_ICON = new Set(["mic", "cam"]);

function drawControls() {
  for (const b of $$("[data-act]")) {
    const act = b.dataset.act;
    if (!LABELS[act]) continue;
    const active = act === "chat" || act === "people" ? panel === act : on[act];
    const name = HAS_OFF_ICON.has(act) && !active ? `${act}-off` : act;
    if (b.dataset.icon !== name) {
      $(".icon", b)?.remove();
      b.prepend(icon(name));
      b.dataset.icon = name;
    }
    b.title = LABELS[act][active ? 0 : 1];
    b.setAttribute("aria-label", b.title);
    b.classList.toggle("off", (act === "mic" || act === "cam") && !active);
    b.classList.toggle("active", (act === "screen" || act === "chat" || act === "people") && active);
  }
  attach($("#preview-video"), tracks.cam);
  $("#preview-video").hidden = !tracks.cam;
  $("#preview-avatar").hidden = !!tracks.cam;
  $("#preview-avatar").textContent = initial($("#name").value);
}

/** Point a video at a track or stream, without restarting it when nothing changed. */
function attach(video, source) {
  if (video.source === source) return;
  video.source = source;
  video.srcObject = source instanceof MediaStreamTrack ? new MediaStream([source]) : source || null;
}

function makeTile(id) {
  const root = el("article", "tile");
  const video = el("video");
  video.autoplay = video.muted = video.playsInline = true;
  const face = el("div", "avatar");
  const tag = el("div", "nametag");
  const who = el("span", "who");
  const muted = icon("mic-off");
  tag.append(muted, who);
  root.append(face, video, tag);
  const t = { root, video, face, who, muted, audio: null };
  if (id === self) video.classList.add("mirror");
  else {
    t.audio = el("audio");
    t.audio.autoplay = true;
    root.append(t.audio);
  }
  $("#tiles").append(root);
  tiles.set(id, t);
  return t;
}

function drawPeople() {
  if (!inMeeting || !self) return;
  const ids = new Set(people.map((p) => p.id));
  for (const [id, t] of tiles) if (!ids.has(id)) { t.root.remove(); tiles.delete(id); }

  for (const p of people) {
    const mine = p.id === self;
    const t = tiles.get(p.id) || makeTile(p.id);
    const state = mine ? { ...on, mic: micLive() } : p;
    const media = remote.get(p.id);
    t.who.textContent = mine ? `${p.name} (you)` : p.name;
    t.muted.style.display = state.mic ? "none" : "";
    t.root.classList.toggle("offline", p.online === false);
    t.face.textContent = initial(p.name);
    const source = !state.cam ? null : mine ? tracks.cam : media?.cam;
    attach(t.video, source);
    t.video.hidden = !source;
    if (t.audio && media?.mic && t.audio.source !== media.mic) {
      attach(t.audio, media.mic);
      play(t.audio);
    }
  }

  const sharer = people.find((p) => (p.id === self ? on.screen : p.screen));
  const screen = sharer && (sharer.id === self ? tracks.screen : remote.get(sharer.id)?.screen);
  $("#stage").hidden = !screen;
  $(".floor").classList.toggle("sharing", !!screen);
  attach($("#stage-video"), screen || null);
  if (screen) $("#stage-label").textContent = sharer.id === self ? "You're sharing your screen" : `${sharer.name} is sharing`;

  const list = people.map((p) => {
    const li = el("li");
    const a = el("span", "avatar", initial(p.name));
    a.setAttribute("aria-hidden", "true");
    li.append(a, el("span", "who", p.id === self ? `${p.name} (you)` : p.name));
    const state = p.id === self ? { ...on, mic: micLive() } : p;
    li.append(icon(state.mic ? "mic" : "mic-off"), icon(state.cam ? "cam" : "cam-off"));
    return li;
  });
  $("#people-list").replaceChildren(...list);
  $(".ctl .count").textContent = people.length;

  $("#draft").placeholder = "Message everyone";
  $("#alone").hidden = people.length > 1 || !!screen;
  layout();
}

function layout() {
  const n = people.length;
  const box = $("#tiles").getBoundingClientRect();
  let best = 1;
  let bestSize = 0;
  for (let c = 1; c <= n; c++) {
    // Choose the grid whose tiles come closest to filling a 4:3 frame.
    const w = box.width / c;
    const h = box.height / Math.ceil(n / c);
    const size = Math.min(w / 4, h / 3);
    if (size > bestSize) [best, bestSize] = [c, size];
  }
  $("#tiles").style.setProperty("--cols", best);
}

// ---- chat

function addMessage(m, mine) {
  const li = el("li", mine ? "mine" : "");
  const meta = el("div", "meta");
  if (!mine) meta.append(el("b", "", m.name));
  const time = new Date(m.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  meta.append(el("span", "", time));
  const text = el("div", "text", m.text);
  text.dir = "auto";
  li.append(meta, text);
  $("#messages").append(li);
  scrollChat(mine);
  if (!mine && panel !== "chat") $(".ctl .dot").hidden = false;
}

function addNote(text) {
  $("#messages").append(el("li", "note", text));
  scrollChat();
}

function scrollChat(force) {
  const box = $("#messages");
  if (force || box.scrollHeight - box.scrollTop - box.clientHeight < 160) box.scrollTop = box.scrollHeight;
}

function openPanel(name) {
  const last = panel;
  panel = panel === name ? null : name;
  $("#panel").hidden = !panel;
  $("#chat").hidden = panel !== "chat";
  $("#people").hidden = panel !== "people";
  $("#panel-title").textContent = panel === "people" ? "Participants" : "Chat";
  if (panel === "chat") {
    $(".ctl .dot").hidden = true;
    scrollChat(true);
    // On touch screens, don't throw the keyboard up before it's wanted.
    if (matchMedia("(hover: hover)").matches) $("#draft").focus();
  } else if (panel) $("#panel-title").focus();
  else if (last) $(`.controls [data-act="${last}"]`).focus();
  drawControls();
  layout();
}

// ---- joining and leaving

function enter() {
  inMeeting = true;
  connectedOnce = false;
  self = token = null;
  retry = 0;
  people = [];
  $("#messages").replaceChildren();
  mesh = new Mesh({
    iceServers: config.iceServers,
    signal: (to, data) => send({ type: "signal", to, data }),
    onMedia(id, streams) {
      remote.set(id, streams);
      drawPeople();
    },
    onStuck(id) {
      const name = people.find((p) => p.id === id)?.name;
      if (name) toast(`Couldn't connect to ${name}. Try the same Wi-Fi, or turn off any VPN.`, true);
    },
  });
  for (const lane of ["mic", "cam", "screen"]) mesh.setTrack(lane, tracks[lane]);
  meter.ctx?.resume(); // needs a tap on some phones
  show("meeting");
  drawControls();
  connect();
}

function teardown() {
  inMeeting = false;
  clearTimeout(retryTimer);
  send({ type: "leave" });
  const old = ws;
  ws = null;
  old?.close();
  mesh?.closeAll();
  mesh = null;
  stopMedia();
  on.screen = false;
  tiles.clear();
  remote.clear();
  $("#tiles").replaceChildren();
  $("#toasts").replaceChildren();
  attach($("#stage-video"), null);
  soundBlocked = micSlow = false;
  clearTimeout(micSlowTimer);
  drawAlert();
  if (panel) openPanel(panel);
  $(".ctl .dot").hidden = true;
}

function copyInvite() {
  return copy(`Join my Parley meeting\n${location.origin}/m/${room}\nMeeting ID: ${room}`, "Invitation copied");
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = el("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (!ok) return toast(`Couldn't copy. Share this link: ${location.origin}/m/${room}`, true);
  }
  toast(done);
}

const ACTIONS = {
  mic: () => setMic(!on.mic),
  cam: () => setCam(!on.cam),
  screen: toggleScreen,
  chat: () => openPanel("chat"),
  people: () => openPanel("people"),
  leave: () => ended(""),
};

document.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act) ACTIONS[act]();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && panel) openPanel(panel);
});

$("#new").onclick = async (e) => {
  const error = $("#home .form-error");
  error.textContent = "";
  e.target.disabled = true;
  try {
    const res = await fetch("/api/meetings", { method: "POST" });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    go(`/m/${body.id}`);
  } catch (err) {
    error.textContent = err instanceof TypeError ? "Couldn't reach the server. Try again." : err.message;
  }
  e.target.disabled = false;
};

$("#join-form").onsubmit = async (e) => {
  e.preventDefault();
  const error = $("#home .form-error");
  // Accept a pasted link, or an ID typed with or without dashes.
  const letters = $("#code").value.trim().toLowerCase().split("/").pop().replace(/[^a-z]/g, "");
  const id = letters.replace(/^(.{3})(.{4})(.{3})$/, "$1-$2-$3");
  if (!/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(id)) return (error.textContent = "That ID should look like abc-defg-hij");
  try {
    if ((await fetch(`/api/meetings/${id}`)).ok) go(`/m/${id}`);
    else error.textContent = "No meeting has that ID";
  } catch {
    error.textContent = "Couldn't reach the server. Try again.";
  }
};

$("#lobby-form").onsubmit = (e) => {
  e.preventDefault();
  if (!$("#name").value.trim()) return $("#name").focus();
  store.set("parley.name", $("#name").value.trim());
  enter();
};
$("#name").oninput = drawControls;

$("#composer").onsubmit = (e) => {
  e.preventDefault();
  const text = $("#draft").value.trim();
  if (text && say(text)) $("#draft").value = "";
};

$("#info").onclick = $("#invite").onclick = $("#copy").onclick = copyInvite;
$("#panel-close").onclick = () => openPanel(panel);
$("#rejoin").onclick = route;
$("#go-home").onclick = () => go("/");

addEventListener("popstate", () => {
  if (inMeeting) teardown();
  route();
});
addEventListener("resize", () => inMeeting && layout());
addEventListener("pagehide", (e) => !e.persisted && inMeeting && send({ type: "leave" }));

setInterval(() => {
  if (!inMeeting) return;
  const now = Date.now();
  for (const p of people) {
    const t = tiles.get(p.id);
    if (!t) continue;
    const talking = p.id === self ? on.mic && meter.level() > 0.04 : p.mic && mesh.audioLevel(p.id) > 0.02;
    if (talking) t.spokeAt = now;
    t.root.classList.toggle("speaking", now - (t.spokeAt || 0) < 400); // hold through the gaps between words
  }
  if (startedAt) {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    $("#clock").textContent = `${h ? h + ":" + String(mm).padStart(2, "0") : mm}:${String(s % 60).padStart(2, "0")}`;
  }
}, 80);

// ---- start

$("#name").value = store.get("parley.name") || "";
try {
  config = await (await fetch("/api/config")).json();
} catch {}
route();
