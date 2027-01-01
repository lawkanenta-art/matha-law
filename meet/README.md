# Parley

Mobile-first video meetings for up to six people.

```sh
npm install
npm start        # http://localhost:3000
npm test
```

Browsers only allow the camera and microphone on `localhost` or over HTTPS, so put it behind HTTPS to use it from a phone. It needs a Node host that supports WebSockets (the `Dockerfile` works as is); a static host such as GitHub Pages can't run it.

## How it works

- `server/app.js`: HTTP, WebSocket connections, input checks and rate limits.
- `server/room.js`: one meeting, covering who is in it, chat, and passing call setup between people.
- `public/mesh.js`: peer-to-peer audio, video and screen sharing (WebRTC). Media does not pass through the server.

Meetings live in memory on one server process. They end when the server restarts, or ten minutes after everyone leaves. Chat is not stored.

## Android app

`android/` is a small app that shows the site full screen. It asks for the server's address the first time it opens. To change it later, hold the app icon and choose "Change address".

```sh
cd android
gradle assembleRelease -Pkeystore=/path/to/key.jks -PkeystorePassword=...
```

You need Gradle 8.13 or newer, JDK 17 or newer, and the Android SDK. Add `-PserverUrl=https://your-site` to build in the address. The keystore needs a key named `parley`. An update installs over an older version only if both were signed with the same key.

## Settings

| Variable | Purpose |
| --- | --- |
| `PORT` | Defaults to 3000 |
| `ICE_SERVERS` | JSON array of STUN/TURN servers. Add a TURN server for people on strict networks |

## Limits

- There are no accounts: anyone who can open the site can start a meeting, and anyone with a meeting's link can join it.
- Most mobile browsers can view a shared screen but can't share their own.
