import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';

const root = join(import.meta.dirname, '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

// Railway sets these itself, so a deployment there needs no extra configuration.
const onRailway = Boolean(process.env.RAILWAY_ENVIRONMENT_ID || process.env.RAILWAY_PROJECT_ID);
const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
if (onRailway && !volume && !process.env.DATA_DIR) {
  console.warn('WARNING: no volume is attached. All chats will be lost on the next deploy.');
}

const dataDir = process.env.DATA_DIR || volume || join(root, 'data');
mkdirSync(dataDir, { recursive: true });

const app = await createApp({
  dbPath: join(dataDir, 'chat.db'),
  appName: process.env.APP_NAME || undefined,
  hostPassword: process.env.HOST_PASSWORD || undefined,
  codeHash: process.env.ACTIVATION_CODE_HASH || undefined,
  trustProxy: onRailway || process.env.TRUST_PROXY === '1',
  ipHeader: onRailway ? 'x-real-ip' : undefined,
});

const port = Number(process.env.PORT) || 3000;
app.server.listen(port, () => {
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const origin = domain ? `https://${domain}` : `http://localhost:${port}`;
  console.log(`Chat app:  ${origin}/`);
  console.log(`Console:   ${origin}/console`);
  if (app.generatedPassword) console.log(`Console password (shown once, save it): ${app.generatedPassword}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().then(() => process.exit(0)));
