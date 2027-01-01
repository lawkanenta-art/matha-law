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

## Put it online with Railway

GitHub Pages can't run this, because it needs a server. On [railway.com](https://railway.com), button names may differ slightly:

1. Sign in with GitHub, create a project from a GitHub repo and pick `matha-law`.
2. In the service's **Settings → Source**, set **Root Directory** to `/chat-app` and the branch to the one that contains this folder.
3. In **Variables**, add `HOST_PASSWORD` (10 or more characters). `APP_NAME` is optional.
4. Attach a **Volume** to the service with the mount path `/data`. Without it, every deploy erases the chats.
5. Deploy, then generate a public domain in **Settings → Networking**.

The app is at that domain and your side is at `/console`. Keep one replica.

On other hosts, build the `Dockerfile` and set `HOST_PASSWORD`, `TRUST_PROXY=1` and `DATA_DIR` (a folder on a persistent disk).

## Tests

`npm test`

## Android app

`android/` is a small app that opens the hosted chat full screen. `android/build.sh https://your-link` builds `orbi.apk` with that link built in; without a link, the app asks for it on first start. Keep the generated `orbi.keystore`: updates only install over the old app if they are signed with the same key.
