# Deployment Guide

## Scope

This repo is ready to deploy as a single-tenant V1 MVP:

- one same-origin Node server
- one built React/PWA frontend served from `dist/`
- protected server-side integrations for OpenAI, Nightscout, and USDA
- local user data stored on-device in IndexedDB

This is not yet a multi-user SaaS architecture. There is no user auth, no server-side per-user database, and no tenant isolation yet.

## Production Requirements

- HTTPS is required for the full phone camera experience
- server-side environment variables for secrets
- a host that can run a Node 22 container or process
- a health check path at `/api/health`

Why HTTPS matters:

- the installed PWA itself works without custom native packaging
- file-picker photo upload works broadly
- live camera APIs used by the in-page camera preview and live barcode scanner need `https://` or `localhost`

## Environment Variables

Required for the features you want enabled:

```bash
OPENAI_API_KEY=
OPENAI_VISION_MODEL=gpt-4o-mini
USDA_API_KEY=
NIGHTSCOUT_URL=
NIGHTSCOUT_AUTH=
```

Runtime binding:

```bash
PORT=8787
HOST=0.0.0.0
```

Notes:

- `HOST=127.0.0.1` is only for local development.
- Managed platforms often inject `PORT` automatically.
- If `HOST` is omitted and the platform provides `PORT`, the server now defaults to `0.0.0.0`.

## Local Production Smoke Test

Build and run the production server locally:

```bash
npm run build
HOST=0.0.0.0 PORT=8787 npm run preview
```

Then verify:

- `http://127.0.0.1:8787/api/health`
- `http://127.0.0.1:8787/api/config`
- app shell loads from `/`

## Docker Deployment

A production `Dockerfile` and `.dockerignore` are included at the repo root.

Build the image:

```bash
docker build -t diabetes-meal-tracker .
```

Run it:

```bash
docker run --rm -p 8787:8787 \
  -e HOST=0.0.0.0 \
  -e PORT=8787 \
  -e OPENAI_API_KEY=... \
  -e OPENAI_VISION_MODEL=gpt-4o-mini \
  -e USDA_API_KEY=... \
  -e NIGHTSCOUT_URL=... \
  -e NIGHTSCOUT_AUTH=... \
  diabetes-meal-tracker
```

## Recommended Hosting Shape

For the current MVP, the recommended path is **Render** using the included [render.yaml](/home/tal/diabetes-managment/render.yaml).

Why Render is the default recommendation for this repo:

- the app is one same-origin Node service, not a serverless split app
- Render's Node web-service model matches the current architecture directly
- Render gives HTTPS and a stable web service without refactoring the backend into functions

Render docs used for this recommendation:

- https://render.com/docs/web-services
- https://render.com/docs/docker
- https://render.com/docs/blueprint-spec

For the current MVP, the deploy shape is:

1. deploy one same-origin Node web service
2. terminate HTTPS at the hosting platform or reverse proxy
3. serve the app and `/api/*` from the same origin
4. keep all secrets in platform environment variables

Even though Render is the default recommendation, the repo still includes a Docker deployment path for Railway, Fly.io, or a VPS.

## Render Deployment

1. Push this repo to GitHub.
2. In Render, create a new Blueprint from the repo.
3. Review `render.yaml` before the first deploy:
   - `name`
   - `region`
   - `plan`
4. Set the secret env vars when Render prompts for the `sync: false` values:
   - `OPENAI_API_KEY`
   - `USDA_API_KEY`
   - `NIGHTSCOUT_URL`
   - `NIGHTSCOUT_AUTH`
5. Do not set `NODE_ENV=production` in the Render env vars for this source build path. The build needs dev dependencies like Vite and TypeScript installed.
6. The Blueprint already forces this in the build step with `npm ci --include=dev && npm run build`.
7. Deploy.
8. Confirm the health check passes at `/api/health`.
9. Add your real custom HTTPS domain.
10. Open that HTTPS domain on the phone and install the PWA.

## First Production Checklist

- deploy behind HTTPS
- confirm the server binds to `0.0.0.0`
- set all required env vars on the host, not in the repo
- verify `/api/health` returns `{"ok":true}`
- open the site on the phone from the real HTTPS domain
- install the PWA
- test live barcode scan
- test meal photo capture
- test Nightscout connection
- test export/import on the phone
- test reminders/notifications on the phone

## Known MVP Limits

- user data is local to the device/browser profile unless exported manually
- clearing browser storage removes local meals and reminders
- there is no account system yet
- OpenAI remains a fallback estimate, not a source of truth for packaged foods
- barcode coverage depends on Open Food Facts data quality
