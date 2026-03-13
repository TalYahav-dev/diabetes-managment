# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Diabetes meal tracking PWA built with React 19, Vite, TypeScript, Dexie, React Router, Tailwind CSS v4, vite-plugin-pwa, and a same-origin Node API server for protected integrations.

## Current State

- Phase 1 through Phase 7 are implemented.
- Meals, meal photos, meal foods, and the latest AI estimate total are stored locally in IndexedDB via Dexie.
- Current screens: Dashboard, BG View, Meal Form, Meal History, Food Search, Settings.
- Packaged food entry now prefers barcode lookup in the meal form, using Open Food Facts barcode matches plus manual-entry and photo-scan fallbacks.
- OpenAI estimation is integrated into the meal form as a fallback for unpackaged foods, with structured output review, editable totals, saved AI totals in history, and `store: false` on server-side requests.
- Nightscout integration is implemented through the local Node API with direct SGV fetch/polling on the server, a dashboard BG summary, a dedicated chart view, and a Settings connection test.
- Reminders are implemented with local CRUD, notification permission handling, foreground checks, and periodic background sync support when available.
- Export/import is implemented in Settings for all Dexie tables, with optional photo inclusion, JSON validation, and confirmation before replacing local data.
- Browser-stored integration secrets are deprecated and scrubbed automatically; OpenAI, USDA, and Nightscout credentials now belong in server environment variables.
- The Node server auto-loads local `.env` and `.env.local` files for development (`.env.local` overrides `.env`), while `.env.example` remains the checked-in template.
- Production deployment prep is underway with a Dockerfile, `.dockerignore`, a Render Blueprint in `render.yaml`, and a dedicated deployment runbook in `docs/DEPLOYMENT.md`.
- The app shell includes an offline banner, offline-aware network UI messaging, and a basic route error boundary.
- The PWA now uses a custom `injectManifest` service worker in `src/sw.ts` for runtime caching and background reminder handling.
- AI carb estimation is implemented against OpenAI, not Claude.
- `npm run build` currently passes, with a remaining non-blocking Vite chunk-size warning on the larger app bundle.
- Remaining work is manual runtime validation with real credentials/devices and any later performance polish.

## Commands

- `npm install`
- `npm run dev:server`
- `npm run dev:server:lan`
- `npm run dev`
- `npm run dev:lan`
- `npm run build`
- `npm run preview`
- `npm run preview:lan`
- `npm run start`

For phone testing on the same network, use the `:lan` scripts and open the app via your computer's LAN IP. `Upload photo` can still invoke the phone camera through the file picker; the live `Start camera` flow still requires HTTPS or localhost because it uses `getUserMedia`.
