// The chat itself, shared by the app and the console. Each side passes its own API prefix and extras.
import { markdown } from './markdown.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const APP = document.body.dataset.app;

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 860px)');
const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const ICON = {
  menu: svg('<path d="M4 8h16M4 16h10"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  trash: svg('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>'),
};
const MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="11"/><path d="M48 18A22 22 0 1 0 54 32"/></svg>';

export class ApiError extends Error {
  constructor(status, data) {
    super(data.error ?? 'network');
    Object.assign(this, { status, data });
  }
}
export const makeApi = (prefix) => async (method, path, body) => {
  let res, data;
  try {
    res = await fetch(prefix + path, {
      method,
      ...(method === 'POST' && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
    });
    data = await res.json();
  } catch {
    throw new ApiError(0, {});
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
};

let toastTimer;
export function toast(text) {
  let node = $('.toast');
  if (!node) {
    node = Object.assign(document.createElement('div'), { className: 'toast' });
    node.setAttribute('role', 'status');
  }
  // A modal dialog covers everything outside it, so the toast has to live inside the open one.
  (document.querySelector('dialog[open]') ?? document.body).append(node);
  node.textContent = text;
  requestAnimationFrame(() => node.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 3500);
}

export function sheet(className, html) {
  const dialog = Object.assign(document.createElement('dialog'), { className: `sheet ${className}`, innerHTML: html });
  document.body.append(dialog);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return dialog;
}

export const themePicker = () => `
  <p class="label">Theme</p><fieldset class="themes" aria-label="Theme">
    ${['system', 'light', 'dark'].map((t) => `<label><input type="radio" name="theme" value="${t}" ${window.theme.get() === t ? 'checked' : ''}><span>${t[0].toUpperCase()}${t.slice(1)}</span></label>`).join('')}
  </fieldset>`;
document.addEventListener('change', (e) => {
  if (e.target.name === 'theme') window.theme.set(e.target.value);
});

// iOS lays the keyboard over the page, so follow the visible area instead.
const fit = () => {
  const view = window.visualViewport;
  document.documentElement.style.setProperty('--app-height', `${view.height}px`);
  document.documentElement.style.setProperty('--app-top', `${view.offsetTop}px`);
};
if (window.visualViewport) {
  visualViewport.addEventListener('resize', fit);
  visualViewport.addEventListener('scroll', fit);
  fit();
}

/**
 * hooks: console (bool), chatRow(chat) → {title, subtitle}, header(chat, role) → {title, pill},
 * empty(chat, role) → {title, text, suggestions}, onSettings(), onPill(), onSignedOut()
 */
export function startChat({ prefix, hooks }) {
  const api = makeApi(prefix);
  const state = { chats: new Map(), chatId: null, guestRole: 'user', online: false, messages: [], more: false, typing: false, waiting: false };
  let events, typingTimer, sentTypingAt = 0, stopTypingTimer, loadSeq = 0, creating = null, reveal = null;

  const root = document.createElement('div');
  root.className = 'app';
  root.innerHTML = `
    <div class="scrim"></div>
    <nav class="side" id="side" aria-label="Chats">
      <div class="side-top"><span class="brand">${MARK}<b></b></span>
        ${hooks.console ? '' : `<button class="icon" data-new aria-label="New chat">${ICON.plus}</button>`}</div>
      <ul class="chats"></ul>
      <button class="settings" type="button">Settings</button>
    </nav>
    <main>
      <header>
        <button class="icon menu" aria-label="Open chats" aria-controls="side" aria-expanded="false">${ICON.menu}<i class="dot" hidden></i></button>
        <div class="heading"><h1></h1><button class="pill" type="button" hidden></button></div>
        ${hooks.console ? '<span class="icon-space"></span>' : `<button class="icon" data-new aria-label="New chat">${ICON.plus}</button>`}
      </header>
      <div class="offline" role="status" hidden>Reconnecting…</div>
      <div class="scroll" tabindex="-1">
        <div class="empty"></div>
        <button class="earlier" type="button" hidden>Show earlier messages</button>
        <ol class="thread"></ol>
        <div class="thinking" hidden><span class="avatar">${MARK}</span><div class="bubble dots"><i></i><i></i><i></i></div><small></small></div>
      </div>
      <button class="icon jump" type="button" aria-label="Jump to latest" hidden>${ICON.down}</button>
      <form class="composer">
        <div class="field"><textarea rows="1" dir="auto" maxlength="8000" enterkeyhint="send"></textarea>
          <button class="send" aria-label="Send" disabled>${ICON.send}</button></div>
        <p class="notice"></p>
      </form>
      <div class="sr" aria-live="polite"></div>
    </main>`;
  document.body.replaceChildren(root);
  const el = Object.fromEntries(Object.entries({
    side: '.side', list: '.chats', menu: '.menu', dot: '.dot', title: 'h1', pill: '.pill', offline: '.offline', scroll: '.scroll',
    empty: '.empty', earlier: '.earlier', thread: '.thread', thinking: '.thinking', jump: '.jump', composer: '.composer',
    input: 'textarea', send: '.send', notice: '.notice', live: '.sr',
  }).map(([key, selector]) => [key, $(selector, root)]));
  $('.brand b', root).textContent = APP;

  const chat = () => state.chats.get(state.chatId);
  const role = () => (hooks.console ? chat()?.role ?? 'ai' : state.guestRole);
  const counterpartOnline = () => (hooks.console ? chat()?.online : state.online);

  // ---------- rendering ----------
  function renderList() {
    const chats = [...state.chats.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    el.list.replaceChildren(...chats.map((c) => {
      const row = document.createElement('li');
      const { title, subtitle, tag } = hooks.chatRow(c);
      row.innerHTML = `<button class="chat" type="button"><span class="name"><i class="presence" hidden></i><b dir="auto"></b><em hidden></em></span><small dir="auto"></small></button>
        <span class="count" hidden></span><button class="icon delete" type="button" aria-label="Delete chat">${ICON.trash}</button>`;
      $('b', row).textContent = title;
      $('small', row).textContent = subtitle ?? '';
      $('em', row).textContent = tag ?? '';
      $('em', row).hidden = !tag;
      $('.presence', row).hidden = !c.online;
      $('.count', row).textContent = c.unread;
      $('.count', row).hidden = !c.unread;
      row.classList.toggle('current', c.id === state.chatId);
      $('.chat', row).onclick = () => { openChat(c.id); closeSide(); };
      $('.delete', row).onclick = () => confirmDelete(c, title);
      return row;
    }));
    if (!chats.length) el.list.innerHTML = `<li class="none">${hooks.console ? 'Chats appear here when someone writes.' : 'Your chats will appear here.'}</li>`;
    const unread = chats.reduce((sum, c) => sum + c.unread, 0);
    el.dot.hidden = !unread;
    document.title = `${unread ? `(${unread}) ` : ''}${APP}${hooks.console ? ' console' : ''}`;
  }

  function renderHeader() {
    const { title, pill } = hooks.header(chat(), role());
    el.title.textContent = title;
    el.pill.textContent = pill ?? '';
    el.pill.hidden = !pill;
    const isAi = role() === 'ai';
    root.dataset.role = role();
    el.input.placeholder = isAi ? `Reply as ${APP}` : `Message ${APP}`;
    el.input.setAttribute('aria-label', el.input.placeholder);
    el.notice.textContent = isAi
      ? `You are writing as ${APP}.`
      : `${APP} can make mistakes. Chats may be read and answered by people.`;
    el.composer.hidden = hooks.console && !chat();
    resizeInput(); // a hidden field measures as zero, so size it again once shown
  }

  function renderEmpty() {
    const show = !state.messages.some((m) => m.kind === 'text') && !loadSeqPending;
    el.empty.hidden = !show;
    if (!show) return;
    const { title, text, suggestions = [] } = hooks.empty(chat(), role());
    el.empty.innerHTML = `${MARK}<h2></h2><p></p><div class="suggestions"></div>`;
    $('h2', el.empty).textContent = title;
    $('p', el.empty).textContent = text ?? '';
    $('.suggestions', el.empty).append(...suggestions.map((s) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: s });
      button.onclick = () => { el.input.value = s; resizeInput(); el.input.focus(); };
      return button;
    }));
  }

  function messageNode(m) {
    const node = document.createElement('li');
    node.dataset.key = m.clientId ?? m.id;
    if (m.kind === 'event') {
      // The marker stores the guest's new role; for the console that is the other side.
      const mine = (m.role === 'ai') === m.mine ? 'the AI' : 'the user';
      node.className = 'event';
      node.textContent = `Roles switched. You are now ${mine}.`;
      return node;
    }
    node.className = `message ${m.mine ? 'mine' : 'theirs'} ${m.role}`;
    node.innerHTML = `${m.role === 'ai' ? `<span class="avatar">${MARK}</span>` : ''}<div class="body"><span class="sr"></span><div class="bubble"></div><div class="meta"></div></div>`;
    $('.sr', node).textContent = m.mine ? 'You:' : m.role === 'ai' ? `${APP}:` : 'User:';
    fillBubble(node, m, m.text);
    const meta = $('.meta', node);
    if (m.status === 'failed') {
      const retry = Object.assign(document.createElement('button'), { type: 'button', className: 'retry', textContent: 'Not sent. Tap to retry' });
      retry.onclick = () => deliver(m);
      meta.append(retry);
    } else if (m.role === 'ai' && !m.status) {
      const copy = Object.assign(document.createElement('button'), { type: 'button', className: 'icon copy', innerHTML: ICON.copy });
      copy.setAttribute('aria-label', 'Copy message');
      copy.onclick = () => navigator.clipboard.writeText(m.text).then(() => toast('Copied'), () => toast('Could not copy'));
      meta.append(copy);
    }
    if (m.status === 'sending') node.classList.add('sending');
    return node;
  }
  function fillBubble(node, m, text) {
    const bubble = $('.bubble', node);
    bubble.dir = 'auto';
    if (m.role === 'ai') bubble.replaceChildren(markdown(text));
    else bubble.textContent = text;
  }

  let loadSeqPending = false;
  function renderThread(keepPlace = false) {
    const top = el.scroll.scrollTop;
    stopReveal();
    el.thread.replaceChildren(...state.messages.map(messageNode));
    el.earlier.hidden = !state.more;
    renderEmpty();
    renderThinking();
    if (keepPlace) el.scroll.scrollTop = top;
    else scrollToEnd(false);
  }

  function renderThinking() {
    const waiting = state.waiting && role() === 'user' && counterpartOnline();
    const show = Boolean(chat()) && !reveal && (state.typing || waiting);
    const slow = !show && state.waiting && role() === 'user' && !counterpartOnline();
    const follow = nearEnd();
    el.thinking.hidden = !show && !slow;
    el.thinking.classList.toggle('slow', slow);
    el.thinking.classList.toggle('from-user', role() === 'ai');
    $('small', el.thinking).textContent = slow ? 'Replies are slow right now. Yours will appear here.' : '';
    if (follow) scrollToEnd();
  }

  const nearEnd = () => el.scroll.scrollHeight - el.scroll.scrollTop - el.scroll.clientHeight < 120;
  function scrollToEnd(smooth = true) {
    el.scroll.scrollTo({ top: el.scroll.scrollHeight, behavior: smooth && !reducedMotion.matches ? 'smooth' : 'instant' });
  }
  el.scroll.addEventListener('scroll', () => { el.jump.hidden = nearEnd(); }, { passive: true });
  el.jump.onclick = () => scrollToEnd();

  // ---------- word-by-word reveal of incoming AI replies ----------
  function stopReveal() {
    if (!reveal) return;
    clearInterval(reveal.timer);
    fillBubble(reveal.node, reveal.message, reveal.message.text);
    reveal.node.classList.remove('revealing');
    reveal = null;
  }
  function startReveal(node, message) {
    stopReveal();
    if (reducedMotion.matches || document.hidden) return;
    const words = message.text.match(/\s*\S+/g) ?? [];
    const step = Math.max(1, Math.ceil(words.length / 80));
    let shown = step;
    fillBubble(node, message, words.slice(0, shown).join(''));
    node.classList.add('revealing');
    const timer = setInterval(() => {
      const follow = nearEnd();
      shown += step;
      if (shown >= words.length) stopReveal();
      else fillBubble(node, message, words.slice(0, shown).join(''));
      if (follow) scrollToEnd(false);
    }, 35);
    reveal = { node, message, timer };
  }

  // ---------- data ----------
  function upsert(message, live) {
    const key = (m) => m.clientId ?? m.id;
    const index = state.messages.findIndex((m) => key(m) === key(message));
    const follow = nearEnd() || message.mine;
    const node = messageNode(message);
    if (index >= 0) {
      if (state.messages[index].id && state.messages[index].status === message.status) return;
      state.messages[index] = message;
      el.thread.children[index].replaceWith(node);
    } else {
      state.messages.push(message);
      node.classList.add('enter');
      el.thread.append(node);
      if (live && !message.mine && message.role === 'ai' && message.kind === 'text') startReveal(node, message);
      if (live && !message.mine && message.kind === 'text') el.live.textContent = message.text;
    }
    if (message.kind === 'text') state.waiting = message.mine && message.role === 'user' && message.status !== 'failed';
    renderEmpty();
    renderThinking();
    if (follow) scrollToEnd();
    else el.jump.hidden = false;
  }

  async function openChat(id) {
    stopTyping();
    if (state.chatId !== id) saveDraft();
    const seq = ++loadSeq;
    const changed = state.chatId !== id;
    state.chatId = id;
    history.replaceState(null, '', id ? `#${id}` : location.pathname);
    if (changed) {
      Object.assign(state, { messages: [], more: false, typing: false, waiting: false });
      loadSeqPending = Boolean(id);
      el.input.value = drafts.get(id) ?? '';
      resizeInput();
      renderThread();
    }
    renderHeader();
    renderList();
    if (!id) return;
    try {
      const { messages, more } = await api('GET', `/chats/${id}/messages`);
      if (seq !== loadSeq) return;
      loadSeqPending = false;
      // A reconnect reloads the open chat; someone reading further up should stay where they are.
      const reading = !changed && !nearEnd();
      const sent = new Set(messages.map((m) => m.clientId));
      const unsent = state.messages.filter((m) => m.status && !sent.has(m.clientId));
      const firstId = messages[0]?.id;
      const older = reading && more ? state.messages.filter((m) => m.id < firstId) : [];
      state.messages = [...older, ...messages, ...unsent];
      if (!older.length) state.more = more;
      const last = state.messages.findLast((m) => m.kind === 'text');
      state.waiting = Boolean(last?.mine && last.role === 'user' && last.status !== 'failed');
      if (chat()) chat().unread = 0;
      renderThread(reading);
      renderList();
    } catch (error) {
      if (seq !== loadSeq) return;
      loadSeqPending = false;
      handleError(error);
    }
  }
  el.earlier.onclick = async () => {
    const id = state.chatId;
    try {
      const { messages, more } = await api('GET', `/chats/${id}/messages?before=${state.messages[0].id}`);
      if (id !== state.chatId) return;
      const fromEnd = el.scroll.scrollHeight - el.scroll.scrollTop;
      state.messages.unshift(...messages);
      state.more = more;
      el.earlier.hidden = !more;
      el.thread.prepend(...messages.map(messageNode));
      el.scroll.scrollTop = el.scroll.scrollHeight - fromEnd;
    } catch (error) { handleError(error); }
  };

  function handleError(error) {
    if (error.status === 401) return hooks.onSignedOut();
    if (error.status === 404) return refresh();
    if (error.status === 429) return toast(`Too many messages. Try again in ${error.data.retryAfter} seconds.`);
    if (error.message === 'too_many_chats') return toast('You have reached the chat limit. Delete an old chat first.');
    toast(error.status ? 'Something went wrong. Try again.' : 'No connection. Check your internet and try again.');
  }

  async function refresh() {
    try {
      const data = await api('GET', '/state');
      applyState(data);
      await openChat(state.chats.has(state.chatId) ? state.chatId : null);
    } catch (error) { handleError(error); }
  }
  function applyState(data) {
    state.chats = new Map(data.chats.map((c) => [c.id, c]));
    if (!hooks.console) Object.assign(state, { guestRole: data.role, online: data.online });
  }

  // ---------- composing ----------
  const drafts = new Map();
  const saveDraft = () => drafts.set(state.chatId, el.input.value);
  function resizeInput() {
    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(el.input.scrollHeight, 160)}px`;
    el.send.disabled = !el.input.value.trim();
  }
  function stopTyping() {
    clearTimeout(stopTypingTimer);
    if (!sentTypingAt) return;
    sentTypingAt = 0;
    if (state.chatId) api('POST', `/chats/${state.chatId}/typing`, { typing: false }).catch(() => {});
  }
  el.input.addEventListener('input', () => {
    resizeInput();
    if (!el.input.value.trim()) return stopTyping();
    clearTimeout(stopTypingTimer);
    stopTypingTimer = setTimeout(stopTyping, 4000);
    if (state.chatId && Date.now() - sentTypingAt > 2500) {
      sentTypingAt = Date.now();
      api('POST', `/chats/${state.chatId}/typing`, { typing: true }).catch(() => {});
    }
  });
  el.input.addEventListener('keydown', (e) => {
    // On touch keyboards Return sends too; Shift+Return, or the paste of multi-line text, gives line breaks.
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      el.composer.requestSubmit();
    }
  });
  el.composer.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = el.input.value.trim();
    if (!text || creating) return;
    if (!state.chatId) {
      el.send.disabled = true;
      try {
        creating = api('POST', '/chats');
        const created = (await creating).chat;
        state.chats.set(created.id, created);
        state.chatId = created.id;
        history.replaceState(null, '', `#${created.id}`);
      } catch (error) {
        el.send.disabled = false;
        return handleError(error);
      } finally { creating = null; }
    }
    el.input.value = '';
    drafts.delete(state.chatId);
    resizeInput();
    clearTimeout(stopTypingTimer);
    sentTypingAt = 0;
    el.input.focus();
    deliver({ kind: 'text', role: role(), mine: true, text, clientId: newId(), chatId: state.chatId });
  });
  // crypto.randomUUID is missing on plain-http LAN addresses, which is how people test on a phone.
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

  async function deliver(message) {
    const { chatId } = message;
    const show = (m) => { if (state.chatId === chatId) upsert(m, false); };
    show({ ...message, status: 'sending' });
    try {
      const sent = await api('POST', `/chats/${chatId}/messages`, { text: message.text, as: message.role, clientId: message.clientId });
      show(sent.message);
    } catch (error) {
      if (error.message === 'role_changed') {
        // Keep the words, but let the writer decide again now that they speak for the other side.
        if (state.chatId === chatId) {
          const index = state.messages.findIndex((m) => m.clientId === message.clientId);
          if (index >= 0) { state.messages.splice(index, 1); el.thread.children[index].remove(); }
          if (!el.input.value) { el.input.value = message.text; resizeInput(); }
        }
        toast('Roles just switched, so this was not sent.');
        return refresh();
      }
      show({ ...message, status: 'failed' });
      handleError(error);
    }
  }

  function confirmDelete(c, title) {
    const dialog = sheet('confirm', `<h2>Delete this chat?</h2><p dir="auto"></p>
      <div class="actions"><button type="button" data-close>Cancel</button><button type="button" class="danger">Delete</button></div>`);
    $('p', dialog).textContent = `“${title}” and its messages will be removed for good.`;
    $('.danger', dialog).onclick = async () => {
      dialog.close();
      try { await api('DELETE', `/chats/${c.id}`); } catch (error) { handleError(error); }
    };
  }

  // ---------- live updates ----------
  function connect() {
    events?.close();
    events = new EventSource(`${prefix}/events`);
    let lost = false;
    const on = (name, handler) => events.addEventListener(name, (e) => handler(JSON.parse(e.data)));
    events.onopen = () => {
      el.offline.hidden = true;
      // Anything sent while the stream was down, or before it first opened, is picked up here.
      refresh();
      lost = false;
    };
    events.onerror = () => {
      if (!lost) setTimeout(() => { if (lost) el.offline.hidden = false; }, 1500);
      lost = true;
      if (events.readyState === EventSource.CLOSED) setTimeout(connect, 3000);
    };
    on('message', ({ chat: updated, message }) => {
      const isCurrent = updated.id === state.chatId;
      const seen = isCurrent && !document.hidden;
      state.chats.set(updated.id, { ...updated, unread: seen ? 0 : updated.unread });
      if (isCurrent) {
        if (!message.mine) { state.typing = false; clearTimeout(typingTimer); }
        if (!loadSeqPending) upsert(message, true);
        if (seen && !message.mine) api('POST', `/chats/${updated.id}/read`).catch(() => {});
      }
      renderList();
      renderHeader();
    });
    on('typing', ({ chatId, typing }) => {
      if (chatId !== state.chatId) return;
      state.typing = typing;
      clearTimeout(typingTimer);
      if (typing) typingTimer = setTimeout(() => { state.typing = false; renderThinking(); }, 8000);
      renderThinking();
    });
    on('role', ({ guestId, role: newRole }) => {
      if (hooks.console) {
        for (const c of state.chats.values()) if (c.guestId === guestId) c.role = newRole;
      } else state.guestRole = newRole;
      state.typing = state.waiting = false;
      renderHeader();
      renderList();
      renderEmpty();
      renderThinking();
    });
    on('presence', ({ guestId, online }) => {
      if (hooks.console) {
        for (const c of state.chats.values()) if (c.guestId === guestId) c.online = online;
        renderList();
      } else state.online = online;
      renderThinking();
    });
    on('deleted', ({ chatId }) => {
      state.chats.delete(chatId);
      if (state.chatId === chatId) openChat(null);
      else renderList();
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && chat()?.unread) {
      chat().unread = 0;
      renderList();
      api('POST', `/chats/${state.chatId}/read`).catch(() => {});
    }
  });

  // ---------- navigation ----------
  const setSide = (open) => {
    root.classList.toggle('side-open', open);
    el.menu.setAttribute('aria-expanded', open);
    el.side.inert = !open && !wide.matches;
  };
  const closeSide = () => setSide(false);
  wide.addEventListener('change', closeSide);
  el.menu.onclick = () => setSide(true);
  $('.scrim', root).onclick = closeSide;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSide(); });
  let touchX = null;
  root.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  root.addEventListener('touchend', (e) => {
    const moved = e.changedTouches[0].clientX - touchX;
    if (root.classList.contains('side-open') && moved < -60) closeSide();
  }, { passive: true });
  for (const button of root.querySelectorAll('[data-new]')) {
    button.onclick = () => { openChat(null); closeSide(); if (wide.matches) el.input.focus(); };
  }
  $('.settings', root).onclick = () => { closeSide(); hooks.onSettings(); };
  el.pill.onclick = () => hooks.onPill?.(chat());

  return {
    api, state, openChat,
    begin(data) {
      applyState(data);
      closeSide();
      const fromLink = location.hash.slice(1);
      const first = state.chats.has(fromLink) ? fromLink
        : !hooks.console && state.guestRole === 'ai' ? data.chats[0]?.id ?? null : null;
      renderHeader();
      renderThread();
      openChat(first);
      connect();
    },
    stop() { events?.close(); },
  };
}
