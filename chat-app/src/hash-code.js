// Prints the value for ACTIVATION_CODE_HASH. Reads the code from stdin so it stays out of shell history.
import { createInterface } from 'node:readline/promises';
import { hashSecret, normalizeCode } from './security.js';

const rl = createInterface({ input: process.stdin, output: process.stderr });
const code = normalizeCode(await rl.question('New activation code: '));
rl.close();
if (code.length < 8) {
  console.error('Use at least 8 characters.');
  process.exit(1);
}
console.log(await hashSecret(code));
