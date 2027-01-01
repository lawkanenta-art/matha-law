import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  is_ai INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS host_sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chats (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  guest_read_id INTEGER NOT NULL DEFAULT 0,
  host_read_id INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS chats_guest ON chats(guest_id, updated_at);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'event')),
  sender TEXT NOT NULL CHECK (sender IN ('guest', 'host')),
  role TEXT NOT NULL CHECK (role IN ('user', 'ai')),
  body TEXT NOT NULL,
  client_id TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (chat_id, sender, client_id)
);
CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id, id);
`;

const PAGE = 100;

/** Exactly one side is the AI at any time; the guest's flag decides which. */
export function roleOf(party, guest) {
  const guestRole = guest.is_ai ? 'ai' : 'user';
  if (party === 'guest') return guestRole;
  return guestRole === 'ai' ? 'user' : 'ai';
}

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  const cache = new Map();
  const q = (sql) => cache.get(sql) ?? (cache.set(sql, db.prepare(sql)), cache.get(sql));

  // `party` is only ever the literal 'guest' or 'host', so it is safe in a column name.
  const chatSelect = (party) => `
    SELECT c.*, g.is_ai,
      (SELECT COUNT(*) FROM messages m
        WHERE m.chat_id = c.id AND m.kind = 'text' AND m.sender <> '${party}' AND m.id > c.${party}_read_id) AS unread,
      (SELECT body FROM messages m WHERE m.chat_id = c.id AND m.kind = 'text' ORDER BY id DESC LIMIT 1) AS preview
    FROM chats c JOIN guests g ON g.id = c.guest_id`;

  const store = {
    close: () => db.close(),

    getSetting: (key) => q('SELECT value FROM settings WHERE key = ?').get(key)?.value,
    setSetting: (key, value) => q('INSERT OR REPLACE INTO settings VALUES (?, ?)').run(key, value),

    guestByToken: (hash) => q('SELECT * FROM guests WHERE token_hash = ?').get(hash),
    guest: (id) => q('SELECT * FROM guests WHERE id = ?').get(id),
    createGuest(hash) {
      const id = randomUUID();
      q('INSERT INTO guests (id, token_hash, created_at) VALUES (?, ?, ?)').run(id, hash, Date.now());
      return store.guest(id);
    },

    createHostSession: (hash, expires) => q('INSERT INTO host_sessions VALUES (?, ?)').run(hash, expires),
    hostSession: (hash) => q('SELECT * FROM host_sessions WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now()),
    deleteHostSession: (hash) => q('DELETE FROM host_sessions WHERE token_hash = ?').run(hash),

    createChat(guestId) {
      const id = randomUUID();
      q('INSERT INTO chats (id, guest_id, updated_at) VALUES (?, ?, ?)').run(id, guestId, Date.now());
      return id;
    },
    chatCount: (guestId) => q('SELECT COUNT(*) AS n FROM chats WHERE guest_id = ?').get(guestId).n,
    chat: (id, party) => q(`${chatSelect(party)} WHERE c.id = ?`).get(id),
    guestChats: (guestId) => q(`${chatSelect('guest')} WHERE c.guest_id = ? ORDER BY c.updated_at DESC`).all(guestId),
    hostChats: () => q(`${chatSelect('host')} ORDER BY c.updated_at DESC LIMIT 500`).all(),
    deleteChat: (id) => q('DELETE FROM chats WHERE id = ?').run(id),
    markRead: (id, party) =>
      q(`UPDATE chats SET ${party}_read_id = COALESCE((SELECT MAX(id) FROM messages WHERE chat_id = ?), 0) WHERE id = ?`).run(id, id),

    messages(chatId, before = Number.MAX_SAFE_INTEGER) {
      const rows = q('SELECT * FROM messages WHERE chat_id = ? AND id < ? ORDER BY id DESC LIMIT ?').all(chatId, before, PAGE + 1);
      return { more: rows.length > PAGE, rows: rows.slice(0, PAGE).reverse() };
    },

    /** Stores the message with the sender's role at this moment, so history survives later switches. */
    addMessage(chatId, { kind = 'text', sender, role, body, clientId = null }) {
      if (clientId) {
        const existing = q('SELECT * FROM messages WHERE chat_id = ? AND sender = ? AND client_id = ?').get(chatId, sender, clientId);
        if (existing) return { message: existing, duplicate: true };
      }
      const now = Date.now();
      const { lastInsertRowid } = q(
        'INSERT INTO messages (chat_id, kind, sender, role, body, client_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(chatId, kind, sender, role, body, clientId, now);
      q('UPDATE chats SET updated_at = ? WHERE id = ?').run(now, chatId);
      if (kind === 'text') {
        const title = [...body.replace(/\s+/g, ' ')].slice(0, 60).join('');
        q("UPDATE chats SET title = ? WHERE id = ? AND title = ''").run(title, chatId);
      }
      return { message: q('SELECT * FROM messages WHERE id = ?').get(lastInsertRowid), duplicate: false };
    },

    /** Flips the guest's role and leaves a marker in the chat. Returns null if nothing changed. */
    switchRole(guestId, isAi, chatId) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const { changes } = q('UPDATE guests SET is_ai = ? WHERE id = ? AND is_ai <> ?').run(+isAi, guestId, +isAi);
        let result = null;
        if (changes) {
          const own = store.guestChats(guestId);
          const target = own.find((c) => c.id === chatId)?.id ?? own[0]?.id ?? store.createChat(guestId);
          const { message } = store.addMessage(target, {
            kind: 'event', sender: 'guest', role: isAi ? 'ai' : 'user', body: 'role-switch',
          });
          result = { chatId: target, message };
        }
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return store;
}
