import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';

const root = join(import.meta.dirname, '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const dataDir = process.env.DATA_DIR || join(root, 'data');
mkdirSync(dataDir, { recursive: true });

const app = await createApp({
  dbPath: join(dataDir, 'chat.db'),
  appName: process.env.APP_NAME || undefined,
  hostPassword: process.env.HOST_PASSWORD || undefined,
  codeHash: process.env.ACTIVATION_CODE_HASH || undefined,
  trustProxy: process.env.TRUST_PROXY === '1',
});

const port = Number(process.env.PORT) || 3000;
app.server.listen(port, () => {
  console.log(`Chat app:  http://localhost:${port}/`);
  console.log(`Console:   http://localhost:${port}/console`);
  if (app.generatedPassword) console.log(`Console password (shown once, save it): ${app.generatedPassword}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().then(() => process.exit(0)));
