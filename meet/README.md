# Parley

Mobile-first video meetings with Claude as a participant.

```sh
npm install
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
npm start        # http://localhost:3000
npm test
```

Browsers only allow the camera and microphone on `localhost` or over HTTPS, so put it behind HTTPS to use it from a phone. It needs a Node host that supports WebSockets (the `Dockerfile` works as is); a static host such as GitHub Pages can't run it.

## How it works

- `server/app.js`: HTTP, WebSocket connections, input checks and rate limits.
- `server/room.js`: one meeting, covering who is in it, roles, the conversation, and when the AI speaks.
- `server/ai.js`: streams replies from Claude.
- `public/mesh.js`: peer-to-peer audio, video and screen sharing (WebRTC), up to 6 people.
- `public/voice.js`: speech recognition and the AI's voice, both from the browser.

Meetings live in memory on one server process. They end when the server restarts, or ten minutes after everyone leaves.

## Settings

| Variable | Purpose |
| --- | --- |
| `PORT` | Defaults to 3000 |
| `AI_NAME` | The AI participant's name. Defaults to Claude |
| `OVERRIDE_CODE` | Replaces the built-in host code |
| `ICE_SERVERS` | JSON array of STUN/TURN servers. Add a TURN server for people on strict networks |

## Limits

- There are no accounts: anyone who can open the site can start a meeting, which uses your Claude credits. Put a sign-in in front of it before sharing it widely.
- Speech recognition depends on the browser (Chrome, Edge and Safari). Some browsers send the audio to their vendor to transcribe. Without it, chat still works.
- Most mobile browsers can view a shared screen but can't share their own.
