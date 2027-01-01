import { $, APP, sheet, startChat, themePicker, toast } from './chat.js';

const app = startChat({
  prefix: '/api',
  hooks: {
    chatRow: (c) => ({ title: c.title || 'New chat' }),
    header: (_, role) => ({ title: APP, pill: role === 'ai' ? "You're the AI" : null }),
    empty: (_, role) => role === 'ai'
      ? { title: 'You are the AI', text: 'Questions will show up here. Answer them however you like.' }
      : { title: 'What can I help with?', suggestions: ['Plan a weekend trip', 'Explain something simply', 'Help me write a message', 'Suggest what to cook tonight'] },
    onSettings: openSettings,
    onPill: openAccess,
    onSignedOut: () => location.reload(),
  },
});

function openSettings() {
  const dialog = sheet('settings-sheet', `<h2>Settings</h2>${themePicker()}
    <p class="about">Replies may be written by people. Avoid sharing passwords or private details.</p>
    <p class="version">Version 1.0</p><div class="actions"><button type="button" data-close>Done</button></div>`);
  // Seven quick taps on the version number open the access screen.
  let taps = 0, timer;
  $('.version', dialog).addEventListener('click', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 1200);
    if (++taps === 7) { dialog.close(); openAccess(); }
  });
}

function openAccess() {
  if (app.state.guestRole === 'ai') return openExit();
  const dialog = sheet('access', `<form><h2>Access code</h2>
    <input name="code" type="text" aria-label="Access code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="128" required autofocus>
    <p class="error" role="alert"></p>
    <div class="actions"><button type="button" data-close>Cancel</button><button class="primary">Continue</button></div></form>`);
  const form = $('form', dialog), error = $('.error', dialog), button = $('.primary', dialog);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    button.disabled = true;
    error.textContent = '';
    try {
      const { chatId } = await app.api('POST', '/access', { code: form.code.value, chatId: app.state.chatId });
      dialog.close();
      await enter('ai', chatId);
    } catch (failure) {
      button.disabled = false;
      if (failure.status === 403) {
        error.textContent = 'That code is not valid.';
        form.code.select();
        form.classList.remove('shake');
        void form.offsetWidth; // restart the animation
        form.classList.add('shake');
      } else if (failure.status === 429) {
        error.textContent = `Too many attempts. Try again in ${Math.ceil(failure.data.retryAfter / 60)} min.`;
      } else error.textContent = 'Could not check the code. Try again.';
    }
  });
}

function openExit() {
  const dialog = sheet('access', `<h2>You're the AI</h2><p>Go back to asking the questions?</p>
    <div class="actions"><button type="button" data-close>Stay</button><button type="button" class="primary">Switch back</button></div>`);
  $('.primary', dialog).onclick = async () => {
    dialog.close();
    try {
      const { chatId } = await app.api('DELETE', `/access?chat=${app.state.chatId ?? ''}`);
      await enter('user', chatId);
    } catch { toast('Could not switch back. Try again.'); }
  };
}

async function enter(role, chatId) {
  app.state.guestRole = role;
  await app.openChat(chatId ?? app.state.chatId);
}

async function start() {
  try {
    app.begin(await app.api('POST', '/session'));
  } catch {
    toast('No connection. Retrying…');
    setTimeout(start, 3000);
  }
}
start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
