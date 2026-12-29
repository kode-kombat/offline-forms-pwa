# Fieldnotes — offline forms collection source

Approved reference: Node.js/Express backend + React/Vite frontend. The complete collection will also include Python/Django and C#/ASP.NET Core APIs; Vue and external-API Next.js frontends; integrated Next.js and C# Razor Pages applications. All belong to **one Gumroad product**, not separately priced starters or stacks.

## Current status

Working Node/React foundation only: React calls a real Express health endpoint through the development proxy. Authentication, forms, photos, offline storage/sync and additional editions are **not implemented here yet**. Existing Django code and silent cuts are historical reference, not completion of this plan.

## Run this exact checkpoint

Requires Node22.19.x and npm. From this repository root:

```sh
nvm use
npm ci
npm test
npm run build
```

In terminal1, run `npm run dev:api` (http://127.0.0.1:54260). In terminal2, run `npm run dev:web`. Open http://127.0.0.1:54261 and confirm “Connected to the Node.js API.” Closing the API and reloading displays an error instead of a false success.

Local preview servers bind only to loopback. This is not a production deployment. No credentials or cloud services are needed for the foundation. `.local/`, node_modules and build output are excluded from Git.

## Source checkpoints

Each real implemented feature will have tested start/end branches and immutable tags, pinned by commit in the lesson. The first foundation checkpoint is the start of the auth feature; an auth-end checkpoint must not exist until authentication has actually been implemented and verified. Each later start supplies completed prerequisites. `git diff <start>..<end>` must show the meaningful code taught on screen.

See docs/IMPLEMENTATION.md and the parent Studio plan at research/editorial/2026-12-25/offline-forms-pwa/SERIES.md.
