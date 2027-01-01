import { createApp } from "./app.js";

const port = Number(process.env.PORT) || 3000;
const iceServers = process.env.ICE_SERVERS ? JSON.parse(process.env.ICE_SERVERS) : undefined;
const app = createApp({ iceServers });

app.server.listen(port, () => console.log(`Parley is running at http://localhost:${port}`));

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => app.close().then(() => process.exit(0)));
