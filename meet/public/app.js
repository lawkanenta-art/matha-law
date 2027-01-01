import { Mesh } from "./mesh.js";
import { Listener, Speaker } from "./voice.js";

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

let config = { aiName: "Claude", iceServers: [] };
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
let speakingAloud = false;
let mesh = null;

const on = { mic: true, cam: true, screen: false, cc: true, voice: true };
const tracks = { mic: null, cam: null, screen: null };
const tiles = new Map();
const remote = new Map(); // participant id -> { mic, cam, screen } streams
const bubbles = new Map(); // AI message id -> text element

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
  if (on.cam) await setCam(true);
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
  mesh?.setTrack(lane, track);
}

// Each lane counts its requests, so a slow permission prompt can't undo a later tap.
const requests = { mic: 0, cam: 0 };

async function setCam(want) {
  const req = ++requests.cam;
  on.cam = want;
  if (!want) setTrack("cam", null);
  else {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (req !== requests.cam) return s.getTracks().forEach((t) => t.stop());
      const track = s.getVideoTracks()[0];
      track.onended = () => setCam(false);
      setTrack("cam", track);
    } catch (e) {
      if (req !== requests.cam) return;
      on.cam = false;
      toast(mediaError(e, "Camera"), true);
    }
  }
  changed();
}

/**
 * The microphone is only captured when there is another person to send it to.
 * Alone with the AI, speech recognition needs the mic to itself on some phones.
 */
async function syncMic() {
  const need = inMeeting && on.mic && people.some((p) => p.id !== "ai" && p.id !== self);
  listener.want(inMeeting && on.mic);
  if (!need) {
    requests.mic++;
    return setTrack("mic", null);
  }
  if (tracks.mic) return;
  const req = ++requests.mic;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (req !== requests.mic) return s.getTracks().forEach((t) => t.stop());
    setTrack("mic", s.getAudioTracks()[0]);
  } catch (e) {
    if (req !== requests.mic) return;
    on.mic = false;
    listener.want(false);
    toast(mediaError(e, "Microphone"), true);
    changed();
  }
}

async function toggleScreen() {
  if (on.screen) {
    on.screen = false;
    setTrack("screen", null);
    return changed();
  }
  if (!navigator.mediaDevices?.getDisplayMedia) return toast("This browser can't share its screen. Try a computer.");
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
  if (!inMeeting) return;
  send({ type: "state", state: { mic: on.mic, cam: on.cam, screen: on.screen } });
  drawPeople();
}

// ---- voice

const listener = new Listener({
  lang: "en-US",
  onInterim(text) {
    tiles.get(self)?.root.classList.toggle("speaking", !!text);
    if (text) caption("You", text);
  },
  onFinal(text) {
    caption("You", text);
    say(text, "voice");
  },
  onFail() {
    toast("Speech recognition isn't available here. Use chat to talk to " + config.aiName + ".", true);
  },
});

const speaker = new Speaker({
  lang: "en-US",
  onSpeaking(active) {
    speakingAloud = active;
    listener.pause(active);
    drawPeople();
  },
});

function setLanguage(lang) {
  listener.setLang(lang);
  speaker.lang = lang;
  store.set("parley.lang", lang);
}

let captionTimer = 0;
function caption(who, text) {
  const box = $("#captions");
  clearTimeout(captionTimer);
  if (!on.cc || !text) return box.replaceChildren();
  const p = box.firstChild || el("p");
  const line = el("span", "", text.length > 180 ? "…" + text.slice(-180) : text);
  line.dir = "auto";
  p.replaceChildren(el("b", "", who), line);
  if (!p.parentNode) box.append(p);
  captionTimer = setTimeout(() => box.replaceChildren(), 6000);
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
      state: { mic: on.mic, cam: on.cam, screen: on.screen },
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
      changed();
      break;
    case "roster":
      onRoster(m.people);
      break;
    case "message":
      addMessage(m, m.from === self);
      if (m.from !== self) caption(m.name, m.text);
      break;
    case "ai-start":
      bubbles.set(m.id, addMessage({ ...m, text: "" }, false));
      break;
    case "ai-delta": {
      const b = bubbles.get(m.id);
      if (!b) break;
      b.textContent += m.text;
      scrollChat();
      caption(config.aiName, b.textContent);
      speaker.push(m.text);
      break;
    }
    case "ai-end":
      if (m.discard) {
        bubbles.get(m.id)?.closest("li").remove();
        speaker.stop();
      } else speaker.flush();
      bubbles.delete(m.id);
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
  const swapped = people.length && next.find((p) => p.id === "ai").role !== people.find((p) => p.id === "ai").role;
  people = next;
  const ids = new Set(people.map((p) => p.id));
  for (const id of [...mesh.peers.keys()]) if (!ids.has(id)) mesh.close(id);
  for (const id of [...remote.keys()]) if (!ids.has(id)) remote.delete(id);
  if (swapped) {
    speaker.stop();
    caption("", "");
    toast("Roles updated");
  }
  syncMic();
  drawPeople();
}

function say(text, via) {
  speaker.stop();
  if (!send({ type: "say", text, via })) {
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
  cc: ["Hide captions", "Show captions"],
  voice: ["Mute AI voice", "Unmute AI voice"],
  chat: ["Close chat", "Open chat"],
  people: ["Close participants", "Show participants"],
};
const HAS_OFF_ICON = new Set(["mic", "cam", "voice"]);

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
    if (b.classList.contains("mini")) b.setAttribute("aria-pressed", String(active));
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
  const face = el("div");
  const tag = el("div", "nametag");
  const who = el("span", "who");
  const role = el("span", "role");
  const muted = icon("mic-off");
  tag.append(muted, who, role);
  root.append(face, video, tag);
  const t = { root, video, face, who, role, muted, status: null, audio: null };
  if (id === self) video.classList.add("mirror");
  else if (id !== "ai") {
    t.audio = el("audio");
    t.audio.autoplay = true;
    root.append(t.audio);
  }
  $("#tiles").append(root);
  tiles.set(id, t);
  return t;
}

function drawFace(t, p) {
  const key = p.role === "ai" ? "orb" : initial(p.name);
  if (t.faceKey === key) return;
  t.faceKey = key;
  const face = key === "orb" ? el("div", "orb") : el("div", "avatar", key);
  if (key === "orb") face.append(el("i"), el("i"), el("i"));
  t.face.replaceWith(face);
  t.face = face;
}

function drawStatus(t, p) {
  // What the AI is doing. While it talks, the label becomes a button to cut in.
  const status = speakingAloud ? "speaking" : p.status;
  const key = speakingAloud ? "stop" : status === "listening" ? "" : status;
  t.root.classList.toggle("is-speaking", status === "speaking");
  t.root.classList.toggle("is-thinking", status === "thinking");
  t.root.classList.toggle("speaking", status === "speaking");
  if (t.statusKey === key) return;
  t.statusKey = key;
  t.status?.remove();
  t.status = null;
  if (!key) return;
  t.status = key === "stop" ? el("button", "status", "Interrupt") : el("span", "status", status === "thinking" ? "Thinking…" : "Speaking");
  if (key === "stop") t.status.onclick = () => speaker.stop();
  t.root.append(t.status);
}

const roleName = (role) => (role === "ai" ? "AI" : "Human");

function drawPeople() {
  if (!inMeeting || !self) return;
  const ids = new Set(people.map((p) => p.id));
  for (const [id, t] of tiles) if (!ids.has(id)) { t.root.remove(); tiles.delete(id); }

  for (const p of people) {
    const mine = p.id === self;
    const t = tiles.get(p.id) || makeTile(p.id);
    const state = mine ? on : p;
    const media = remote.get(p.id);
    t.who.textContent = mine ? `${p.name} (you)` : p.name;
    const label = roleName(p.role);
    if (t.role.textContent !== label) {
      const first = !t.role.textContent;
      t.role.textContent = label;
      t.role.className = `role ${p.role}`;
      if (!first) requestAnimationFrame(() => t.role.classList.add("changed"));
    }
    t.muted.toggleAttribute("hidden", !!state.mic);
    t.muted.style.display = state.mic ? "none" : "";
    t.root.classList.toggle("offline", p.online === false);
    drawFace(t, p);
    const source = !state.cam ? null : mine ? tracks.cam : media?.cam;
    attach(t.video, source);
    t.video.hidden = !source;
    if (t.audio) attach(t.audio, media?.mic);
    if (p.id === "ai") drawStatus(t, p);
  }

  const sharer = people.find((p) => (p.id === self ? on.screen : p.screen));
  const screen = sharer && (sharer.id === self ? tracks.screen : remote.get(sharer.id)?.screen);
  $("#stage").hidden = !screen;
  $(".floor").classList.toggle("sharing", !!screen);
  attach($("#stage-video"), screen || null);
  if (screen) $("#stage-label").textContent = sharer.id === self ? "You're sharing your screen" : `${sharer.name} is sharing`;

  const list = people.map((p) => {
    const li = el("li");
    const a = el("span", `avatar ${p.role}`, p.role === "ai" ? "" : initial(p.name));
    a.setAttribute("aria-hidden", "true");
    li.append(a, el("span", "who", p.id === self ? `${p.name} (you)` : p.name), el("span", `role ${p.role}`, roleName(p.role)));
    const state = p.id === self ? on : p;
    li.append(icon(state.mic ? "mic" : "mic-off"));
    if (p.id !== "ai") li.append(icon(state.cam ? "cam" : "cam-off"));
    return li;
  });
  $("#people-list").replaceChildren(...list);
  $(".ctl .count").textContent = people.length;

  const me = people.find((p) => p.id === self);
  $("#draft").placeholder =
    me?.role === "ai"
      ? `Answer ${config.aiName} as the AI`
      : people.length > 2
        ? `Say “${config.aiName}” to ask the AI`
        : `Message ${config.aiName}`;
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
  meta.append(el("span", "", m.via === "voice" ? `Spoken · ${time}` : time));
  const text = el("div", "text", m.text);
  text.dir = "auto";
  li.append(meta, text);
  $("#messages").append(li);
  scrollChat(mine);
  if (!mine && panel !== "chat") $(".ctl .dot").hidden = false;
  return text;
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
  });
  for (const lane of ["mic", "cam", "screen"]) mesh.setTrack(lane, tracks[lane]);
  speaker.unlock();
  show("meeting");
  drawControls();
  connect();
  if (!listener.supported) listener.onFail();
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
  listener.want(false);
  speaker.stop();
  caption("", "");
  stopMedia();
  on.screen = false;
  tiles.clear();
  remote.clear();
  bubbles.clear();
  $("#tiles").replaceChildren();
  $("#toasts").replaceChildren();
  attach($("#stage-video"), null);
  if (panel) openPanel(panel);
  $(".ctl .dot").hidden = true;
}

async function copyInvite() {
  const url = `${location.origin}/m/${room}`;
  const text = `Join my Parley meeting\n${url}\nMeeting ID: ${room}`;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = el("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (!ok) return toast(`Couldn't copy. Share this link: ${url}`, true);
  }
  toast("Invitation copied");
}

const ACTIONS = {
  mic() {
    on.mic = !on.mic;
    if (inMeeting) syncMic();
    changed();
  },
  cam: () => setCam(!on.cam),
  screen: toggleScreen,
  chat: () => openPanel("chat"),
  people: () => openPanel("people"),
  leave: () => ended(""),
  cc() {
    on.cc = !on.cc;
    if (!on.cc) caption("", "");
    drawControls();
  },
  voice() {
    on.voice = speaker.enabled = !on.voice;
    if (!on.voice) speaker.stop();
    drawControls();
  },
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
$("#lang").onchange = (e) => setLanguage(e.target.value);

$("#composer").onsubmit = (e) => {
  e.preventDefault();
  const text = $("#draft").value.trim();
  if (text && say(text, "chat")) $("#draft").value = "";
};

$("#info").onclick = $("#copy").onclick = copyInvite;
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
  for (const p of people)
    if (p.id !== self && p.id !== "ai") tiles.get(p.id)?.root.classList.toggle("speaking", p.mic && mesh.audioLevel(p.id) > 0.02);
  if (startedAt) {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    $("#clock").textContent = `${h ? h + ":" + String(mm).padStart(2, "0") : mm}:${String(s % 60).padStart(2, "0")}`;
  }
}, 250);

// ---- start

$("#name").value = store.get("parley.name") || "";
const options = [...$("#lang").options].map((o) => o.value);
const saved = store.get("parley.lang");
const guess = options.find((v) => v.split("-")[0] === navigator.language.split("-")[0]);
$("#lang").value = options.includes(saved) ? saved : guess || "en-US";
setLanguage($("#lang").value);

try {
  config = await (await fetch("/api/config")).json();
  $$("[data-ai-name]").forEach((e) => (e.textContent = config.aiName));
} catch {}
route();
