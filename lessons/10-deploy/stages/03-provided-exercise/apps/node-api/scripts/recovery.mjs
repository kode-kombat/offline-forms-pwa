import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
const [mode, source, target, secretFile] = process.argv.slice(2);
async function hashFile(file) {
  const digest = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}
const checkPrivate = (file) => {
  const st = fs.statSync(file);
  if (!st.isFile() || st.mode & 0o077)
    throw Error('Recovery inputs must be private mode0600 files.');
};
const privateFile = (file) => {
  const st = fs.statSync(file);
  if (!st.isFile() || st.mode & 0o077)
    throw Error('Recovery inputs must be private mode0600 files.');
  return fs.readFileSync(file);
};
function validate(database) {
  const db = new Database(database, { readonly: true, fileMustExist: true });
  try {
    if (
      db.pragma('integrity_check', { simple: true }) !== 'ok' ||
      db.pragma('foreign_key_check').length
    )
      throw Error('SQLite recovery integrity check failed.');
    return Object.fromEntries(
      ['users', 'sessions', 'reports', 'attachments'].map((name) => [
        name,
        db.prepare('SELECT COUNT(*) AS n FROM ' + name).get().n
      ])
    );
  } finally {
    db.close();
  }
}
if (
  !['backup', 'restore'].includes(mode) ||
  !path.isAbsolute(source || '') ||
  !path.isAbsolute(target || '')
)
  throw Error(
    'Usage: recovery.mjs backup /private/db /new/snapshot /private/secret OR restore /private/snapshot /new/data-directory'
  );
process.umask(0o077);
// Fail before reading/copying data if the destination exists. No destructive restore mode.
fs.mkdirSync(target, { mode: 0o700, recursive: false });
let success = false;
try {
  if (mode === 'backup') {
    if (!secretFile)
      throw Error('Backup also requires the stable private session-secret file.');
    checkPrivate(source);
    const secret = privateFile(secretFile);
    if (secret.toString('utf8').trim().length < 32)
      throw Error('Invalid session secret.');
    const db = new Database(source, { readonly: true, fileMustExist: true });
    try {
      await db.backup(path.join(target, 'fieldnotes.sqlite3'));
    } finally {
      db.close();
    }
    fs.chmodSync(path.join(target, 'fieldnotes.sqlite3'), 0o600);
    fs.writeFileSync(path.join(target, 'session-secret'), secret, {
      flag: 'wx',
      mode: 0o600
    });
    const counts = validate(path.join(target, 'fieldnotes.sqlite3'));
    const files = {};
    for (const name of ['fieldnotes.sqlite3', 'session-secret'])
      files[name] = await hashFile(path.join(target, name));
    fs.writeFileSync(
      path.join(target, 'manifest.json'),
      JSON.stringify(
        { version: 1, createdAt: new Date().toISOString(), counts, files },
        null,
        2
      ) + '\n',
      { flag: 'wx', mode: 0o600 }
    );
    console.log(
      'Verified private online SQLite snapshot and stable session secret. Store this whole directory securely, outside source/public assets.'
    );
  } else {
    const manifest = JSON.parse(privateFile(path.join(source, 'manifest.json')));
    if (
      manifest.version !== 1 ||
      Object.keys(manifest.files).sort().join(',') !==
        'fieldnotes.sqlite3,session-secret'
    )
      throw Error('Unknown recovery manifest.');
    for (const name of ['fieldnotes.sqlite3', 'session-secret']) {
      checkPrivate(path.join(source, name));
      if ((await hashFile(path.join(source, name))) !== manifest.files[name])
        throw Error('Recovery digest mismatch.');
    }
    const counts = validate(path.join(source, 'fieldnotes.sqlite3'));
    for (const name of ['users', 'sessions', 'reports', 'attachments'])
      if (counts[name] !== manifest.counts[name])
        throw Error('Recovery row counts differ.');
    // Exercise: restore the stable session secret together with the verified database.
    for (const name of ['fieldnotes.sqlite3']) {
      fs.copyFileSync(
        path.join(source, name),
        path.join(target, name),
        fs.constants.COPYFILE_EXCL
      );
      fs.chmodSync(path.join(target, name), 0o600);
      if ((await hashFile(path.join(target, name))) !== manifest.files[name])
        throw Error('Restored file digest mismatch.');
    }
    validate(path.join(target, 'fieldnotes.sqlite3'));
    console.log(
      'Verified recovery into a NEW private directory. Configure both restored database and restored secret; existing data was not overwritten.'
    );
  }
  success = true;
} finally {
  if (!success)
    console.error(
      'Recovery did not complete. The new partial directory is retained privately for inspection; do not start it.'
    );
}
