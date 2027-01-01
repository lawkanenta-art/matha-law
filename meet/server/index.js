import { createApp } from "./app.js";
import { createClaude } from "./ai.js";

const port = Number(process.env.PORT) || 3000;
const aiName = process.env.AI_NAME || "Claude";

let iceServers;
if (process.env.ICE_SERVERS) iceServers = JSON.parse(process.env.ICE_SERVERS);

const app = createApp({
  ai: createClaude({ name: aiName }),
  aiName,
  overrideCode: process.env.OVERRIDE_CODE,
  iceServers,
});

app.server.listen(port, () => console.log(`Parley is running at http://localhost:${port}`));

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => app.close().then(() => process.exit(0)));
