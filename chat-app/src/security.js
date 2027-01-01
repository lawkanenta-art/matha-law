import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 32;

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export async function hashSecret(secret) {
  const salt = randomBytes(16);
  const key = await scryptAsync(secret, salt, KEY_LENGTH);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifySecret(secret, stored) {
  const [salt, key] = stored.split(':').map((part) => Buffer.from(part, 'hex'));
  const candidate = await scryptAsync(secret, salt, KEY_LENGTH);
  return key.length === candidate.length && timingSafeEqual(key, candidate);
}

// Phone keyboards change case and swap in typographic dashes; neither should fail a correct code.
export const normalizeCode = (code) =>
  code.trim().toUpperCase().replace(/[\u2010-\u2015\u2212]/g, '-');

/** Fixed-window limiter. `take` counts the attempt before any async work, so parallel requests can't slip past. */
export class Limiter {
  #hits = new Map();
  constructor(max, windowMs) {
    this.max = max;
    this.windowMs = windowMs;
    setInterval(() => this.#sweep(), windowMs).unref();
  }
  /** Returns 0 if allowed, otherwise the seconds left until the window resets. */
  take(key) {
    const now = Date.now();
    let hit = this.#hits.get(key);
    if (!hit || hit.resetAt <= now) this.#hits.set(key, (hit = { count: 0, resetAt: now + this.windowMs }));
    if (hit.count >= this.max) return Math.ceil((hit.resetAt - now) / 1000);
    hit.count += 1;
    return 0;
  }
  refund(key) {
    const hit = this.#hits.get(key);
    if (hit) hit.count = Math.max(0, hit.count - 1);
  }
  #sweep() {
    const now = Date.now();
    for (const [key, hit] of this.#hits) if (hit.resetAt <= now) this.#hits.delete(key);
  }
}
