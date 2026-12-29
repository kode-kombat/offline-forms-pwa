import Database from 'better-sqlite3';
import session from 'express-session';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function openDatabase(filename) {
  if (filename !== ':memory:')
    fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports(
      id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
      operation_id TEXT NOT NULL, fingerprint TEXT NOT NULL, form TEXT NOT NULL,
      created_at TEXT NOT NULL, UNIQUE(owner_id,operation_id)
    );
    CREATE TABLE IF NOT EXISTS attachments(
      id INTEGER PRIMARY KEY, report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
      attachment_id TEXT NOT NULL, name TEXT NOT NULL, media_type TEXT NOT NULL,
      bytes BLOB NOT NULL, UNIQUE(report_id,attachment_id)
    );
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,
      salt TEXT NOT NULL, verifier TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions(
      id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL
    );
  `);
  return db;
}
export function createUser(db, username, password) {
  if (
    typeof username !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(username)
  )
    throw Error('Username must be1–100 letters, digits, dots, underscores or hyphens.');
  if (typeof password !== 'string' || password.length < 16 || password.length > 1024)
    throw Error('Use a unique password of16–1024 characters.');
  const salt = randomBytes(16).toString('hex');
  const verifier = scryptSync(password, salt, 64).toString('hex');
  // UNIQUE username deliberately rejects replacement of an existing account.
  const result = db
    .prepare('INSERT INTO users(username,salt,verifier) VALUES(?,?,?)')
    .run(username, salt, verifier);
  return { id: String(result.lastInsertRowid), name: username };
}
export function seedDemo(db) {
  for (const username of ['Holmes', 'Watson']) {
    if (db.prepare('SELECT id FROM users WHERE username=?').get(username)) continue;
    createUser(db, username, 'community-demo-2026');
  }
}
export function authenticate(db, username, password) {
  if (
    typeof username !== 'string' ||
    typeof password !== 'string' ||
    username.length > 100 ||
    password.length > 1024
  )
    return null;
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
  // Run the established password KDF even for an unknown local account.
  const value = scryptSync(password, user?.salt || 'unknown-local-user', 64);
  return user && timingSafeEqual(value, Buffer.from(user.verifier, 'hex'))
    ? { id: String(user.id), name: user.username }
    : null;
}
export class SQLiteSessions extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.timer = setInterval(() => {
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    }, 60000);
    this.timer.unref();
  }
  get(id, cb) {
    try {
      const row = this.db
        .prepare('SELECT data FROM sessions WHERE id=? AND expires>?')
        .get(id, Date.now());
      cb(null, row ? JSON.parse(row.data) : null);
    } catch (e) {
      cb(e);
    }
  }
  set(id, value, cb = () => {}) {
    try {
      const expires = value.cookie?.expires
        ? Date.parse(value.cookie.expires)
        : Date.now() + 30 * 86400000;
      this.db
        .prepare(
          'INSERT INTO sessions(id,data,expires) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,expires=excluded.expires'
        )
        .run(id, JSON.stringify(value), expires);
      cb(null);
    } catch (e) {
      cb(e);
    }
  }
  touch(id, value, cb = () => {}) {
    try {
      this.db
        .prepare('UPDATE sessions SET expires=? WHERE id=?')
        .run(Date.parse(value.cookie.expires) || Date.now() + 30 * 86400000, id);
      cb(null);
    } catch (e) {
      cb(e);
    }
  }
  destroy(id, cb = () => {}) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE id=?').run(id);
      cb(null);
    } catch (e) {
      cb(e);
    }
  }
  close() {
    clearInterval(this.timer);
  }
}
