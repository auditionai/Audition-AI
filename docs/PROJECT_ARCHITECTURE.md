# Audition AI: Project Architecture and AI Handoff

This document is the starting point for any engineer or AI agent modifying this repository. Read it before changing routing, authentication, generation, payments, database schema, Netlify Functions, or Cloudflare Workers.

## Product and runtime topology

Audition AI is a browser product for AI image generation, image editing, video generation, prompt work, gallery/history, Vcoin payments, and custom dance-video orders.

```text
Browser
  -> React shell (desktop or mobile)
  -> Supabase Auth + public database reads
  -> /api/*
       -> Netlify Functions during compatibility/rollback
       -> Cloudflare API Worker on the production /api/* route
  -> queue-submit
       -> Supabase job row + Vcoin transaction
       -> Cloudflare Queue Router
       -> GPTI2 or TST Queue Worker
       -> provider, R2 result storage, Supabase terminal event
       -> browser gallery/realtime update
```

The production website is an SPA. Netlify's final `/* -> /index.html` redirect must stay last in `netlify.toml`.

## Repository map

| Path | Ownership and responsibility | Change when |
| --- | --- | --- |
| `index.tsx` | Desktop/mobile React bootstrap. | Changing the root render. |
| `App.tsx` | Desktop shell selection, auth state, URL routing, desktop views. | Adding desktop routes or auth behavior. |
| `mobile-app/src/` | Mobile shell and mobile-specific views/styles. The root app lazy-loads it below the mobile breakpoint. | Changing mobile UX. |
| `components/` | Shared desktop UI, layout, notifications, tours, check-in. | Changing shared presentation behavior. |
| `views/` | Desktop pages and feature tools. | Changing a desktop surface. |
| `services/` | Browser clients for Supabase, queue, storage, analytics, providers, payments. | Changing browser-to-backend contracts. |
| `shared/` | Cross-client validation, routing, recipes, display, and queue types. | Changing contracts used by browser/functions/workers. |
| `utils/` | Browser-only utilities. | Adding local UI helpers. |
| `netlify/functions/` | Compatibility API/functions and scheduled/background logic. | Adding or changing `/api/*` behavior. |
| `cloudflare/` | Production edge API, queue consumers, R2 ingestion, notification workers. | Changing worker deployments or queue processing. |
| `supabase/migrations/` | Ordered schema and RPC history. | Changing database shape, RLS, indexes, or RPCs. |
| `scripts/` | Manual operations, audits, rendering and recovery utilities. | Running a named operational task only. |
| `public/` | Desktop static assets. | Adding web-served static files. |
| `mobile-app/public/` | Mobile Vite static assets. Kept separately because mobile builds independently. | Adding mobile assets. |

## Frontend

### Shell selection

`shared/shellDetection.ts` selects the mobile shell at 767 px or below. Query flags `?desktop=1` and `?mobile=1` force a shell for testing. `App.tsx` lazy-loads `mobile-app/src/App.tsx` for the mobile shell; otherwise it renders the desktop app.

### Desktop routes

`App.tsx` owns route parsing and browser history. Do not introduce a second router without migrating this logic deliberately.

| URL | Desktop view |
| --- | --- |
| `/` | Marketing/landing page |
| `/app`, `/home` | App home |
| `/login`, `/register` | Dedicated authentication page |
| `/generate/image`, `/generate/video` | Generation workspace |
| `/tools/:featureId` | Editing/tool workspace |
| `/gallery`, `/prompt-library`, `/topup`, `/profile` | User areas |
| `/admin` | Admin area |
| `/dat-lam-video-ai` | Dance-video orders |

Application routes are intentionally visible without an auth redirect. A signed-out user sees the app shell and reaches `/login?next=<current path>` only after choosing sign-in. After authentication, the auth page returns to a validated internal `next` URL.

### UI ownership

- `components/Layout.tsx`: desktop navigation, account state, theme, layout chrome.
- `views/Home.tsx`: desktop home and feature selection.
- `views/ToolWorkspace.tsx`: chooses feature-tool implementations under `views/features/`.
- `views/features/GenerationTool.tsx`: image generation.
- `views/features/EditingTool.tsx`: image editing.
- `views/features/VideoTool.tsx`: video and motion generation.
- `views/Gallery.tsx`, `views/PromptLibrary.tsx`, `views/TopUp.tsx`, `views/Settings.tsx`: user workflows.
- `views/Admin.tsx` and `views/admin-v2/`: operations, pricing, queue and account administration.

Large files are intentional high-risk areas. Prefer extracting a cohesive component/service with tests instead of broad rewrites of `views/Admin.tsx`, `services/economyService.ts`, or `netlify/functions/_queue-worker.ts`.

## Authentication and browser services

`services/supabaseClient.ts` owns the browser Supabase client, session cache, device key, email auth, and Google OAuth. It is the only browser auth entrypoint.

| Service | Responsibility |
| --- | --- |
| `economyService.ts` | Profiles, Vcoin, settings, pricing, payments, admin data. |
| `serverQueueService.ts` | Authenticated browser calls to queue and payment APIs. |
| `storageService.ts` | Gallery/history and R2-facing browser flows. |
| `concurrencyService.ts` | Queue/availability presentation and polling. |
| `providerCatalog.ts`, `tstCatalog.ts` | Provider model and pricing data. |
| `analyticsService.ts` | Browser telemetry events. |

Never put service-role keys, R2 write keys, provider keys, SePay secrets, or Cloudflare worker secrets in `VITE_*` variables. Browser values are public after build.

## Generation and queue flow

1. A feature tool builds a typed recipe from `shared/queueRecipes.ts`.
2. `services/serverQueueService.ts` posts it to `/api/queue-submit` with the Supabase bearer token and a client-platform header.
3. `netlify/functions/queue-submit.ts` authenticates the user, validates the recipe/catalog, reserves Vcoin and creates/updates the generation job atomically through Supabase RPCs.
4. In dedicated mode it wakes `cloudflare/queue-router.js`; the router selects the GPTI2 or TST Cloudflare Queue.
5. `queue-gpti2-worker.js` handles compatible image/edit jobs. `queue-tst-worker.js` handles image/video/edit jobs and delayed polling.
6. A worker records logs/status/result, stores output in R2 when applicable, performs safe retries/refunds, and emits terminal events.
7. The app receives terminal updates through Supabase Realtime and gallery polling.

The server owns price, provider access, queue limits, state transitions, and refunds. Do not trust values supplied by the browser.

## Netlify Functions

`netlify.toml` maps legacy and compatibility `/api/*` URLs to files under `netlify/functions/`. Keep API route names stable because the browser and Cloudflare API worker use them as contracts.

| Group | Examples | Purpose |
| --- | --- | --- |
| Queue | `queue-submit`, `queue-tick`, `queue-reconcile`, `queue-watchdog` | Queue admission and recovery. |
| Admin | `admin-*`, `force-rescue-failed-jobs` | Restricted operations and diagnostics. |
| Storage | `storage-upload-url`, `storage-delete`, `gallery-images`, `download_proxy` | Signed upload/delete and media retrieval. |
| Payment | `sepay-*`, `create-topup-payment`, `redeem-giftcode` | Payment reconciliation and Vcoin top-up. |
| Provider | `tst-*`, `provider-catalog`, `direct-image-edit`, `review-character-image` | Provider compatibility endpoints. |
| Video scripts | `video-script-*` | Script/director job lifecycle. |

Internal modules start with `_`. They are imported helpers, not public endpoints. Files ending in `-scheduled` or `queue-cron` are scheduled operations.

Netlify Functions run in Lambda compatibility mode. Keep Function-scoped environment variables below the platform limit. Prefer build-only scope for public `VITE_*` frontend variables; do not leave obsolete provider variables in the Functions scope.

## Cloudflare Workers

Read `cloudflare/README.md` before deployment. Active worker configs are separate to isolate failure domains:

| Config | Worker |
| --- | --- |
| `cloudflare/api.wrangler.jsonc` | Production `/api/*` edge worker, with a bounded Netlify compatibility fallback. |
| `cloudflare/queue-router.wrangler.jsonc` | Authenticated queue producer/router. |
| `cloudflare/queue-gpti2.wrangler.jsonc` | GPTI2 queue consumer. |
| `cloudflare/queue-tst.wrangler.jsonc` | TST queue consumer and delayed polling. |
| `cloudflare/direct-edit.wrangler.jsonc` | Direct image-edit lane. |
| `cloudflare/video-script.wrangler.jsonc` | Video script/director lane. |
| `cloudflare/operations.wrangler.jsonc` | Queue recovery and cleanup cron. |
| `cloudflare/telegram-wrangler.jsonc` | Telegram notification worker. |
| `cloudflare/wrangler.jsonc` | R2 ingestion and retention worker. |

`wrangler.jsonc` at repository root and `cloudflare/queue-worker.wrangler.jsonc` are explicit legacy 410 stubs. Keep them as rollback guards unless the deployed infrastructure is retired and the deployment runbook is updated in the same change.

## Supabase database

Supabase provides Auth, Postgres, storage metadata and Realtime. Schema evolution is append-only under `supabase/migrations/` and must be applied in filename order.

Database domains represented by migrations/services:

- user profiles, roles, locks, device/account controls;
- Vcoin balances, ledger/snapshots, gift codes, top-ups and SePay reconciliation;
- generated media/jobs, terminal events, gallery history and cleanup retention;
- provider model prices, provider routing, allowed models, concurrency/queue claims;
- prompt library data and usage;
- dance-video order state;
- system settings, admin queue views, indexes and RLS/RPC hardening.

Migrations are source-of-truth deployment history, not disposable cache. Do not delete or reorder applied migrations. For a new schema change, add a new timestamped migration. Manual SQL in `scripts/` is for named maintenance/recovery only; read it before execution.

## Configuration and secrets

Use `.env.example` as the local variable inventory. `.env`, `.env.local`, generated backups, audit snapshots, `.netlify`, `dist`, and agent output are intentionally ignored.

| Platform | Holds |
| --- | --- |
| Browser build | Public Supabase URL/anon key and public R2 URLs only. |
| Netlify | Compatibility API secrets, provider keys, payment secrets, queue-router secret. |
| Cloudflare Workers | Worker-specific service-role/provider/payment secrets via `wrangler secret put`. |
| Supabase | Auth/OAuth configuration and database secrets/RLS. |

## Commands and validation

```bash
npm run dev                 # Vite frontend
npm run dev:netlify         # Netlify Functions + frontend
npm run build               # Typecheck + production frontend build
npm run typecheck:functions # Function TypeScript check
npm run test:provider-routing
npm run test:provider-result-url
npm run check               # Full lint/build/type/function/provider check
```

For a narrow frontend routing change, run `npm run build` and verify direct paths such as `/home`, `/generate/image`, `/generate/video`, `/login`, and `/register`. For queue/database changes, also run the relevant provider checks and inspect the matching worker configuration.

## Cleanup policy

The following legacy files were removed because no production entrypoint/import referenced them: old Home/Layout variants, `WelcomeScreen`, obsolete dock/login debug scripts, CPU profiling output, and old redesign notes.

Do not remove:

- `supabase/migrations/`: reproducible schema history;
- `scripts/*.sql`: named recovery/maintenance utilities;
- `cloudflare/*legacy*` stubs: explicit deployment safety guards;
- duplicated `public` and `mobile-app/public` assets: each belongs to a separate Vite build;
- ignored root database dumps/backups without an explicit recovery-retention decision.

## Change checklist for AI agents

1. Identify the owning layer first: desktop UI, mobile UI, browser service, Netlify API, Cloudflare worker, or Supabase.
2. Preserve server-side authorization, pricing, queue validation and RLS boundaries.
3. Add a migration rather than editing historical migrations.
4. Keep provider/job payload contracts aligned in `shared/`, Netlify Functions, and Cloudflare Workers.
5. Do not expose secrets in frontend code, docs, logs, `wrangler` vars, or commits.
6. Validate the smallest relevant command, then run the broader check when changing shared contracts.
