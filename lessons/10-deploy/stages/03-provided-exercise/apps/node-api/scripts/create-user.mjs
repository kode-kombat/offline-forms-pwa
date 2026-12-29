import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, createUser } from '../src/database.mjs';
const [database, username, passwordFile] = process.argv.slice(2);
if (!database || !path.isAbsolute(database) || !username || !passwordFile)
  throw Error(
    'Usage: node apps/node-api/scripts/create-user.mjs /absolute/private/db.sqlite3 Username /private/password-file'
  );
process.umask(0o077);
const stat = fs.statSync(passwordFile);
if (!stat.isFile() || stat.mode & 0o077)
  throw Error('Password file must have mode0600.');
fs.mkdirSync(path.dirname(database), { recursive: true, mode: 0o700 });
if (fs.statSync(path.dirname(database)).mode & 0o077)
  throw Error('Use a dedicated mode0700 database directory.');
const db = openDatabase(database);
try {
  createUser(db, username, fs.readFileSync(passwordFile, 'utf8').replace(/\r?\n$/, ''));
  console.log(
    'Created account without replacing any existing account. Password was not printed.'
  );
} finally {
  db.close();
}
