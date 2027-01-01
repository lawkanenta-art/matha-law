# Chat app

A mobile chat app that looks and works like an AI assistant, with a person writing the replies. A code, entered on a hidden screen, swaps the two roles. It installs to the home screen on iPhone and Android.

## Run it

Needs Node 22.13 or newer. There is nothing to install.

```sh
cd chat-app
cp .env.example .env   # optional: set HOST_PASSWORD and APP_NAME
npm start
```

- App, for the other person: `http://localhost:3000/`
- Console, where you reply: `http://localhost:3000/console`

If `HOST_PASSWORD` is empty, a password is generated and printed on the first start.

## How roles work

| | App user | Console |
|---|---|---|
| Normal | asks | writes the AI replies |
| After the code | writes the AI replies | asks |

- **Open the hidden screen:** menu → Settings → tap "Version 1.0" seven times quickly.
- **Switch back:** tap the role label at the top of the chat. Either side can do it.
- The role belongs to the person, so it covers all of their chats and survives a reload.
- Every message keeps the role it was sent with. If roles switch while someone is writing, the server refuses the message and the text goes back in the box.

## Security

- The code is checked only on the server, against a salted scrypt hash. Neither the code nor its hash is sent to the browser.
- Five wrong codes lock that person out for 15 minutes. Twenty from one network address do the same.
- To change the code, run `npm run hash-code` and put the result in `.env` as `ACTIVATION_CODE_HASH`. Do this if the default code has been shared.
- Sessions use HttpOnly, SameSite cookies, and only token hashes are stored. Messages are stored unencrypted in `data/chat.db`.

## Put it online

GitHub Pages can't run this, because it needs a server. Use any host that runs Node with a persistent disk and HTTPS, then set `HOST_PASSWORD`, `TRUST_PROXY=1` and `DATA_DIR` (a folder on that disk). Run a single instance.

## Tests

`npm test`
