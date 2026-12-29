# Run, restart and recover the Node/React PWA

This edition is a single Node22.19 process, Express5, built React/Vite and a private persistent SQLite database. It includes every previous feature. The temporary HTTPS lab uses the official `cloudflared` CLI without account login, a domain purchase or a paid service. It is a real HTTPS test path, not durable production hosting.

Use synthetic work in the temporary lab. Its hostname changes with a new tunnel. Browser drafts, photos, queue and service-worker storage belong to their original origin: a new hostname does not automatically gain the previous hostname's local data. Choose your stable production origin before collecting real work.

## Complete local prerequisite

```sh
nvm use
npm ci
npm test
npm run test:scheduler
npm run build
SEED_DEMO=1 SERVE_WEB=1 npm run start:api
```

The ordinary localhost fixture is Holmes / community-demo-2026 at http://127.0.0.1:54260. It is disposable. Production mode refuses demo seeding and test mode. Stop only your own foreground process with Ctrl+C; preserve useful data and other running services.

## Actual temporary HTTPS lab

Install the official cloudflared CLI for your platform using its publisher's instructions. This project does not download executables or initiate account login.

```sh
npm run demo:https
```

If the CLI is outside PATH:

```sh
CLOUDFLARED_BINARY=/absolute/path/to/cloudflared npm run demo:https
```

If you already have an actual HTTPS reverse proxy pointing to an otherwise unused local port, reuse it explicitly instead of allocating another temporary hostname:

```sh
HTTPS_LAB_ORIGIN=https://your-existing-test-host.example \
HTTPS_LAB_PORT=54312 npm run demo:https
```

Use the real canonical origin and configured loopback upstream port. The lab starts only its own Node process on that unused port; it does not configure or stop your existing proxy. The same variables work with `npm run test:deployment:https`. This is useful when your network delays new temporary DNS records. The example hostname is a placeholder. A timed-out new hostname remains a failed startup; the helper does not change system DNS, route to an invented address or bypass certificate errors.

In the default mode, the controller builds React, creates a new private `.local/https-lab-*` directory, provisions one synthetic Learner account with a unique random password, obtains a temporary HTTPS hostname, then starts only its own loopback Node process. It waits for actual public DNS/HTTPS health before announcing readiness. Read your private password file locally; never include it in source, screenshots or published assets. The UI does not advertise shared localhost credentials on the public hostname. The terminal names the URL and private password-file path, not the password.

Open that URL in Chrome. Download reference lists while connected and wait for offline readiness. Choose Hall → Kitchen → Lighting, attach a synthetic photo, go Offline and explicitly queue a snapshot. Save different editor Notes. Reload while Offline, reconnect and wait for the original receipt. Confirm the original photo and separate Notes rather than assuming a status badge is proof.

Ctrl+C stops the lab's owned Node/tunnel children. Private local data is retained. Quick Tunnels are temporary testing/development infrastructure with no uptime guarantee; Internet/DNS/edge failures are real failures, not permission to disable TLS checks. Never expose the shared demo accounts. Do not use the temporary origin as an indefinite collection service.

## Execute the HTTPS/restart/recovery journey

```sh
npm run test:deployment:https
```

This explicitly starts a temporary public service containing only a fresh synthetic account and fixture data. It uses actual trusted TLS without certificate-error bypass. It checks secure HttpOnly cookies, a protected login, offline photo/reload/reconnection, a real Node process restart, then verified recovery into a fresh private directory with the original database and session secret. The same browser cookie must still authenticate; the original report/image and separate local Notes must survive. Screenshots and result JSON are in the retained lab's private `proof` directory. The controller stops its own processes on completion. This is bounded Chrome verification, not physical-phone/Safari or uninterrupted-background execution certification.

`npm run test:lab:lifecycle` additionally checks actual owned-process cleanup on Ctrl+C/SIGINT and SIGTERM during tunnel allocation, DNS waiting and callback checks. These use labeled local process/DNS-readiness fixtures, not fake TLS evidence. They verify the parent exits, its Node/tunnel children exit, registered check cleanup runs, and an unrelated local service remains available.

Run the inherited API, scheduler and browser commands too. A build and a healthy shell alone do not establish working offline data or successful recovery.

## A persistent deployment needs a stable origin and private storage

Use Node22.19, a persistent writable filesystem for this one-process SQLite design, a stable HTTPS origin, an actual process supervisor and a local TLS reverse proxy. This is not an ephemeral/serverless filesystem or a horizontally scaled multi-writer database recipe. Provisioning a real server/domain and its operational monitoring is separate from the temporary lab.

The implemented runtime refuses noncanonical/non-HTTPS origins, relative or in-memory production database paths, non-loopback listening, broad proxy trust, missing/short/default session secrets, shared demo seeding, test mode, missing built files and a database directory readable by other users. The API requires its canonical HTTPS host for private routes. Health is a deliberately nonsecret readiness response.

Only the loopback reverse proxy is trusted. The actual proxy must set the correct Host and overwrite forwarding headers. Exposing the Node listener directly or trusting arbitrary upstream headers breaks that deployment boundary. Secure cookies depend on the real HTTPS/proxy path, not merely setting an environment variable.

For your own stable HTTPS service, prepare a dedicated private directory and secret/password files without printing their values:

```sh
node --input-type=module -e "import fs from 'node:fs'; import {randomBytes} from 'node:crypto'; process.umask(0o077); fs.mkdirSync('.local/private/data',{recursive:true,mode:0o700}); for(const name of ['session-secret','password']) fs.writeFileSync('.local/private/'+name,randomBytes(48).toString('base64url')+'\n',{flag:'wx',mode:0o600});"
node apps/node-api/scripts/create-user.mjs "$PWD/.local/private/data/fieldnotes.sqlite3" Learner "$PWD/.local/private/password"
```

Read the generated password privately and manage it as an account credential. Provisioning refuses to replace an existing username. It uses the existing established password hashing implementation. Neither password nor session secret belongs in a command argument, Git, a public web directory or a tutorial screenshot. Store the session secret outside disposable build directories and supply the same value after restart.

A configuration example for an already configured stable proxy/host is:

```sh
NODE_ENV=production \
APP_ORIGIN=https://forms.example.com \
DATABASE_PATH="$PWD/.local/private/data/fieldnotes.sqlite3" \
SESSION_SECRET_FILE="$PWD/.local/private/session-secret" \
HOST=127.0.0.1 TRUST_PROXY=loopback SERVE_WEB=1 \
npm run start:api
```

`forms.example.com` is a placeholder, not a provisioned host. Configure the actual TLS proxy and supervisor for your server; keep this process's host, origin, data path and secret consistent. The temporary lab executes these runtime boundaries against its actual assigned HTTPS hostname rather than claiming that the example host exists.

## Back up an online database with its session secret

Use the SQLite online backup API, not a raw copy of one database file while WAL writes are active. Pick a NEW destination directory whose parent already exists:

```sh
node apps/node-api/scripts/recovery.mjs backup \
  "$PWD/.local/private/data/fieldnotes.sqlite3" \
  "$PWD/.local/private/snapshot-01" \
  "$PWD/.local/private/session-secret"
```

The tool creates a private directory, backs up the live database, checks SQLite integrity/foreign keys, and records file digests and row counts. The private snapshot contains users/password verifiers, session data, reports and photos, plus the stable session secret. Protect and back up the whole directory outside public/source assets. An unencrypted private snapshot is sensitive; use your established encrypted backup system for external storage. No backup encryption scheme is implemented here.

## Restore into a NEW directory, then switch configuration

```sh
node apps/node-api/scripts/recovery.mjs restore \
  "$PWD/.local/private/snapshot-01" \
  "$PWD/.local/private/restored-01"
```

The tool refuses an existing destination, validates the manifest, digests, database integrity and row counts, and copies into the new private directory. It never overwrites the existing deployment database. A failure retains its new partial directory for inspection; do not start that partial state.

Stop your owned Node process before switching its configuration. Keep the same stable origin and use BOTH `restored-01/fieldnotes.sqlite3` and `restored-01/session-secret`. Existing unexpired server sessions can then remain valid. A different secret invalidates cookies; expired or revoked sessions still require the original account to sign in. Restoring an older backup also restores its older session rows: a logout or revocation after the backup can be undone. For an incident recovery, invalidate restored sessions and rotate the secret before starting, following your account recovery policy. Review the chosen snapshot and recovery scope carefully; the default tool reproduces the snapshot rather than guessing that policy.

Server recovery is not a backup of unsent browser drafts/photos. Those remain in the device's original-origin IndexedDB. Receipt delivery remains duplicate-safe through the original owner/operation ID; Sent still requires a valid receipt committed locally. Phones may suspend closed pages; retry timing is opportunistic.

## References

- [Express reverse proxy configuration](https://expressjs.com/en/guide/behind-proxies/)
- [better-sqlite3 online backup API](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md#backupdestination-options---promise)
- [Cloudflare Quick Tunnel scope and limitations](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
