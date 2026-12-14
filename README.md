# sumorouter-fe

The customer dashboard for **SumoRouter**, an OpenAI-compatible AI gateway.
This repository holds only the end-user side of the console; the admin console
is not part of it.

## What's inside

| Area | Pages |
| --- | --- |
| Sign-in | Login, register, Google OAuth callback, email verification, password reset, invites, 2FA |
| Overview | Quick start, integrations (Claude Code, Cursor, Cline, n8n, …), usage & request logs, free quota, packages |
| Build | API docs, playground (streaming chat, attachments, history), API keys, model catalog |
| Account | Billing & top-ups, profile & security, affiliate program, support tickets |

Bilingual UI (Bahasa Indonesia / English), light & dark themes.

## Stack

React 19 · TypeScript · Vite · Tailwind CSS 4 · [Kumo](https://github.com/cloudflare/kumo) UI ·
TanStack Query · React Router · ECharts

## Getting started

Requirements: Node.js 22+ and a running SumoRouter backend.

```bash
npm install
cp .env.example .env   # then set BACKEND_URL
npm run dev
```

```bash
npm run build   # type-check + production build into dist/ + host config
npm run lint    # oxlint
```

## Configuration

One variable, read from the shell, a local `.env`, or the hosting platform's
environment settings (a `.env` file is never deployed):

| Variable | Example | Used by |
| --- | --- | --- |
| `BACKEND_URL` | `https://api.example.com` | `npm run dev` proxies `/api` and `/v1` to it; `npm run build` writes it into the host's proxy rules (Netlify, Vercel); Cloudflare Pages Functions read it at runtime |
| `VITE_API_URL` | `https://api.example.com` | Host shown in the copyable code samples (Quick Start, API Docs, Integrations). Empty uses the dashboard's own origin |

No trailing slash. `API_URL`, the old name, still works for `npm run dev`.

On the **backend**, set `PUBLIC_URL` and `CORS_ORIGIN` to the dashboard's URL
(see [Deploying](#deploying)).

### API host in the code samples

Quick Start, API Docs and Integrations print a base URL. By default
`VITE_API_URL` is **empty** and the samples use the dashboard's own origin (the
branding `site_url`), so a fresh clone shows `https://app.example.com/v1`.

Set it only when the AI API sits on a different host than the dashboard, e.g.
`api.example.com` while the dashboard is `app.example.com`:

```
VITE_API_URL=https://api.example.com
```

It is inlined at build time — no runtime variable is read — so changing it means
rebuilding and redeploying `dist`. **To go back to the built-in default:** remove
the `VITE_API_URL` line from `.env` (or leave it empty), keep `BACKEND_URL`
pointing at the backend, run `npm run build`, then deploy the new `dist`. The
dashboard and its proxy are unaffected either way: this variable only changes
the text of the copyable samples.

## Deploying

The dashboard talks to the backend on its own origin (`/api` for the dashboard,
`/v1` for the AI API). Whatever host you use must therefore **proxy `/api/*` and
`/v1/*` to the backend** and serve `index.html` for every other path. The configs
below do both; you only set `BACKEND_URL`.

On the **backend**, set `PUBLIC_URL` and `CORS_ORIGIN` to the dashboard's URL
(e.g. `https://app.example.com`): Google sign-in returns to `PUBLIC_URL`, and the
code samples fall back to it as the API base URL when `VITE_API_URL` is empty.

### Netlify

Import the repo; `netlify.toml` already sets the build. Add an environment
variable `BACKEND_URL=https://api.example.com` and deploy. The build writes
`dist/_redirects` with the proxy and the SPA fallback.

### Vercel

Import the repo with the **Other** framework preset (`vercel.json` sets it) and add
`BACKEND_URL`. The build writes `.vercel/output` (Build Output API) with the proxy
routes and the SPA fallback.

### Cloudflare Pages

Build command `npm run build`, output directory `dist`. Add `BACKEND_URL` under
*Settings → Variables and Secrets*. `functions/api` and `functions/v1` proxy to it at
runtime (streaming included) and pass the client IP as `X-Real-IP`; Pages serves
`index.html` for unknown paths on its own.

### Other static hosts

`npm run build` also writes `dist/_redirects` (Netlify-style rules, understood by
several hosts) and `dist/404.html` (for GitHub Pages and similar). Hosts that cannot
proxy to another origin need a reverse proxy in front, or use Docker below.

### Docker (nginx)

The `Dockerfile` builds the app and serves it with nginx, which also proxies the
backend:

```bash
docker build -t sumorouter-fe .
docker run -p 8080:80 -e BACKEND_UPSTREAM=your-backend:8080 sumorouter-fe
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `BACKEND_UPSTREAM` | `backend:8080` | Where nginx forwards `/api/` and `/v1/` |
| `TRUSTED_PROXIES` | _(unset)_ | Proxies whose `X-Forwarded-For` is trusted (see `real-ip.sh`) |

### Things to know about platform proxies

- **Timeouts.** Netlify and Vercel proxies cut off long requests. A long streamed
  completion in the playground may be closed early; AI clients (Claude Code, Cursor,
  ...) can point straight at the backend's URL instead of the dashboard's.
- **Client IP.** Behind Netlify or Vercel the backend sees the platform's address
  unless it reads the forwarded headers; per-IP rate limits and IP allow-lists on
  keys work best with Cloudflare Pages or Docker.

Branding (site name, logo, favicon, Open Graph tags) comes from the backend at
runtime through `/api/branding`, so the same build can serve any brand.

## Project layout

```
scripts/        hosting.mjs: per-platform proxy + SPA fallback, run after vite build
functions/      Cloudflare Pages Functions (proxy for /api and /v1)
cloudflare/     the proxy those functions share
src/
  pages/        one file per route (playground/ is the chat playground)
  components/   shared UI pieces
  lib/          API client, auth, formatting, theme, payments
  i18n/         id.ts (source of keys) and en.ts
```

## Contributing

Issues and pull requests are welcome. Please run `npm run build` and
`npm run lint` before opening a PR, and add every new UI string to both
`src/i18n/id.ts` and `src/i18n/en.ts`.

## License

[MIT](LICENSE)
