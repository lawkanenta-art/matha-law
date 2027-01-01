import { $, APP, makeApi, sheet, startChat, themePicker, toast } from './chat.js';

const prefix = '/api/host';
const api = makeApi(prefix);

function showLogin() {
  document.body.innerHTML = `<form class="login"><h1>Sign in</h1>
    <label>Password<input name="password" type="password" autocomplete="current-password" required autofocus></label>
    <p class="error" role="alert"></p><button class="primary">Sign in</button></form>`;
  const form = $('form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('.error');
    error.textContent = '';
    try {
      await api('POST', '/login', { password: form.password.value });
      begin(await api('GET', '/state'));
    } catch (failure) {
      error.textContent = failure.status === 403 ? 'Wrong password.'
        : failure.status === 429 ? `Too many attempts. Try again in ${Math.ceil(failure.data.retryAfter / 60)} min.`
        : 'Could not sign in. Try again.';
    }
  });
}

function begin(data) {
  const app = startChat({
    prefix,
    hooks: {
      console: true,
      chatRow: (c) => ({ title: c.title || 'New chat', subtitle: `${c.guestName}${c.preview ? ` · ${c.preview}` : ''}`, tag: c.role === 'user' ? 'Switched' : null }),
      header: (c, role) => c
        ? { title: role === 'ai' ? c.guestName : APP, pill: role === 'ai' ? "You're the AI" : "You're the user" }
        : { title: 'Console' },
      empty: (c, role) => !c ? { title: 'No chat open', text: 'Pick a chat from the list to start replying.' }
        : role === 'ai' ? { title: 'No messages yet', text: `${c.guestName} has not written anything.` }
        : { title: 'What can I help with?', text: `${c.guestName} will answer as ${APP}.` },
      onSettings() {
        const dialog = sheet('settings-sheet', `<h2>Settings</h2>${themePicker()}
          <div class="actions"><button type="button" class="out">Sign out</button><button type="button" data-close>Done</button></div>`);
        $('.out', dialog).onclick = async () => {
          dialog.close();
          try { await api('POST', '/logout'); app.stop(); showLogin(); } catch { toast('Could not sign out. Try again.'); }
        };
      },
      onPill(c) {
        if (c.role === 'ai') return toast('You write the AI replies in this chat.');
        const dialog = sheet('access', `<h2>You're the user here</h2><p></p>
          <div class="actions"><button type="button" data-close>Stay</button><button type="button" class="primary">Switch back</button></div>`);
        $('p', dialog).textContent = `${c.guestName} entered the code and is answering as ${APP}. Take the AI role back?`;
        $('.primary', dialog).onclick = async () => {
          dialog.close();
          try { await api('POST', `/chats/${c.id}/reset-role`); } catch { toast('Could not switch back. Try again.'); }
        };
      },
      onSignedOut() { app.stop(); showLogin(); },
    },
  });
  app.begin(data);
}

async function start() {
  try {
    begin(await api('GET', '/state'));
  } catch (error) {
    if (error.status === 401) return showLogin();
    toast('No connection. Retrying…');
    setTimeout(start, 3000);
  }
}
start();
