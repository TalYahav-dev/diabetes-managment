# Diabetes Meal Tracker PWA - Implementation Plan

## Context
Tal has T1D (Omnipod Dash 4 + Dexcom G7 + AAPS loop) and wants a personal meal tracking app to log meals, calculate carbs, capture meal photos, get AI carb estimates, view Nightscout BG data, and receive eat/drink reminders. Building as a PWA with local-only storage.

## Current Progress
- Phase 1 scaffold is complete: routing shell, bottom navigation, Dexie persistence, dashboard, meal form, meal history, settings, and PWA registration/build output.
- Phase 2 is complete: camera capture, secure-context-aware file upload fallback, thumbnail generation, photo persistence, and meal photo display in lists.
- Phase 3 is complete: Open Food Facts + USDA search, normalized result caching, portion entry, meal-food draft persistence, carb rollup in the meal form, and the standalone `/foods` screen.
- Phase 4 is complete: OpenAI meal-photo estimation with structured output, editable estimate review, application into the meal carb field, saved AI totals in the meal form/history, and `store: false` on Chat Completions requests.
- Phase 5 is complete: Nightscout SGV fetch/polling, dashboard BG summary, full `/bg` chart with target range + meal markers, and a Settings connection test.
- Phase 6 is complete: reminder CRUD, notification permission handling, foreground reminder checks, and a custom service worker with periodic background reminder sync where supported.
- Phase 7 is complete: full Dexie export/import, optional photo inclusion in backups, import validation with confirmation, offline state indicators, loading/empty-state polish, and a basic route-level error boundary.
- Barcode-first packaged food lookup is now implemented in the meal form using Open Food Facts barcode matches, manual barcode entry, and a lazy-loaded scanner/photo fallback. OpenAI photo estimation remains as a fallback for unpackaged foods.
- Server-side secret management is now implemented: OpenAI, Nightscout, and USDA credentials are read from the Node server environment instead of browser settings.
- Deployment prep is now in progress: a production Dockerfile, `.dockerignore`, a Render Blueprint (`render.yaml`), and a deployment runbook have been added for the current single-tenant MVP.
- Build status: `npm run build` passes on the current codebase after the server-managed secret migration. There is still a non-blocking Vite chunk-size warning for the larger app bundle.
- Still pending manual runtime validation: live camera testing on device, live OpenAI estimation with real server credentials, live Nightscout connectivity with real server credentials, live notification delivery/permission behavior on a real browser/device, and an end-to-end export/import restore check on a real browser/device.

## Implemented So Far
- Core local-first meal logging works with IndexedDB-backed meal CRUD, timestamps, notes, tags, and thumbnails.
- Meal photos can be captured from camera or uploaded from file input, then stored as full blobs plus smaller thumbnails.
- Food search works against Open Food Facts and USDA, with food items added into a meal draft and rolled up into the confirmed carb field.
- Packaged food entry now prefers barcode lookup against Open Food Facts, with results flowing into the same meal-food draft and carb rollup path as text search.
- OpenAI photo estimation now runs through the server-side proxy as a fallback for unpackaged foods, keeping the real API key out of browser storage while preserving the same meal-form review flow.
- Nightscout BG viewing now runs through the server-side proxy, with the same dashboard summary card, dedicated `/bg` chart view, time-range switching, and meal markers overlaid from local meal timestamps.
- Reminder management works in Settings with meal/water/custom reminders, weekday scheduling, permission prompts, and background sync registration when the browser allows it.
- Backup and restore now export/import all Dexie tables from Settings, with JSON validation before import, replacement confirmation, and an option to exclude photos from the backup.
- The app shell now shows online/offline state clearly, guards network-dependent flows, scrubs legacy browser-stored secrets, and falls back to a basic error boundary if a route render fails.
- Dashboard and meal history reflect the current feature set, including AI-assisted meals, current BG summary, and saved AI estimate totals where available.
- Settings now show server integration status while keeping only local preferences, reminders, and backup controls in IndexedDB.
- Bottom navigation and routing now include the dedicated `/bg` Nightscout screen.

## Next Phase
- No new feature phase is active yet. The current next stage is deployment readiness for the single-tenant MVP: HTTPS hosting, real-device/runtime validation, and then later performance/code-splitting polish if needed.

## Tech Stack
- **React 19 + Vite + TypeScript** - client-side SPA for the local-first UI
- **Dexie.js v4** - IndexedDB wrapper with `useLiveQuery` for reactive queries
- **React Router v7** - client-side routing
- **Tailwind CSS v4** - mobile-first styling
- **vite-plugin-pwa** - service worker, manifest, offline caching via Workbox
- **Node.js API server** - same-origin backend for OpenAI, Nightscout, USDA, static asset serving, and server-managed secrets
- **OpenAI vision-capable model** - AI carb estimation from meal photos with structured JSON output, called only from the server

## Data Model (IndexedDB via Dexie)

Five tables:

### meals
| Field | Type | Description |
|-------|------|-------------|
| id | string | Auto-generated UUID |
| timestamp | Date | When the meal was eaten (indexed) |
| description | string | Meal description |
| photoBlob | Blob \| null | Full resolution meal photo |
| photoThumbnail | Blob \| null | 200px wide thumbnail for lists |
| carbsEstimated | number \| null | AI-suggested carb count |
| carbsFinal | number | User-confirmed carb count |
| notes | string | Optional notes |
| tags | string[] | e.g. "breakfast", "high-carb" |
| createdAt | Date | Record creation time |
| updatedAt | Date | Last update time |

### foods (cached search results)
| Field | Type | Description |
|-------|------|-------------|
| id | string | source + sourceId composite |
| source | string | "openfoodfacts" \| "usda" |
| sourceId | string | ID from the source API |
| name | string | Food name |
| brand | string \| null | Brand if applicable |
| carbsPer100g | number | Carbs per 100 grams |
| servingSizeG | number \| null | Standard serving size in grams |
| carbsPerServing | number \| null | Carbs per standard serving |
| nutrients | object | Full nutrient breakdown |
| cachedAt | Date | When this was cached |

### mealFoods (junction: foods added to a meal)
| Field | Type | Description |
|-------|------|-------------|
| id | string | Auto UUID |
| mealId | string | References meals.id (indexed) |
| foodId | string \| null | References foods.id (null if manual entry) |
| name | string | Denormalized food name for display |
| portionG | number | Portion size in grams |
| carbsForPortion | number | Calculated carbs for this portion |

### reminders
| Field | Type | Description |
|-------|------|-------------|
| id | string | Auto UUID |
| type | string | "meal" \| "water" \| "custom" |
| label | string | Display text for the reminder |
| timeOfDay | string | "HH:MM" format |
| daysOfWeek | number[] | 0=Sun..6=Sat |
| enabled | boolean | Whether reminder is active |
| lastFiredAt | Date \| null | Last time notification was shown |

### settings
| Field | Type | Description |
|-------|------|-------------|
| key | string | Primary key |
| value | any | Setting value |

Keys used locally now: `defaultCarbUnit`, `theme`, `exportFormat`
Legacy keys from earlier browser-stored secret versions may still appear in imported backups, but the app scrubs them from client storage automatically.

### Dexie Schema
```typescript
const db = new Dexie("DiabetesMealTracker");
db.version(1).stores({
  meals: "id, timestamp, createdAt",
  foods: "id, source, name, cachedAt",
  mealFoods: "id, mealId, foodId",
  reminders: "id, type, enabled",
  settings: "key"
});
```

## UI Screens

Six views accessible from a bottom navigation bar:

### 1. Dashboard (`/`)
- Today's meals in chronological order
- Current BG from Nightscout (if configured) with trend arrow
- Daily carb total
- Floating "Log Meal" button

### 2. Log Meal (`/meals/new`, `/meals/:id/edit`)
- Timestamp picker (defaults to now)
- Text description
- Camera capture button with photo preview
- "Estimate Carbs with AI" button (sends photo to an OpenAI vision-capable model)
- "Search Foods" button to add individual items with portions
- Carb count input (pre-filled from AI estimate or food sum)
- Save / Cancel

### 3. Meal History (`/meals`)
- Scrollable list of past meals with thumbnail, date, description, carbs
- Filter by date range
- Tap to view detail or edit

### 4. Food Search (`/foods`)
- Search bar querying Open Food Facts + USDA in parallel
- Results show name, brand, carbs per 100g / per serving
- Tap to add to current meal with portion input

### 5. BG/CGM View (`/bg`)
- SVG line chart of Nightscout CGM data
- Target range band (70-180 mg/dL) highlighted in green
- Meal markers overlaid on the graph
- Time range selector: 3h / 6h / 12h / 24h
- Current BG reading with trend arrow and time since last reading

### 6. Settings (`/settings`)
- Server integration status for Nightscout, USDA, and OpenAI
- Nightscout server connection test
- Reminder management (list with add/edit/delete)
- Export data (JSON download, option with/without photos)
- Import data (JSON upload with confirmation)

## External API Integration

### Open Food Facts
- **Search**: `GET https://world.openfoodfacts.org/cgi/search.pl?search_terms={query}&search_simple=1&action=process&json=1&page_size=20`
- **Carb data**: `product.nutriments.carbohydrates_100g`
- **Rate limit**: 10 req/min — debounce user input to 500ms
- **User-Agent header required**: `DiabetesMealTracker/1.0`

### USDA FoodData Central
- **Search**: proxied through the Node server to `GET https://api.nal.usda.gov/fdc/v1/foods/search?...`
- **Carb data**: In `foodNutrients` array, nutrient with `nutrientId: 1005`
- **Rate limit**: 1000 req/hour, free API key from data.gov
- **Role**: Secondary source when Open Food Facts has no results

### Nightscout
- **CGM entries**: proxied through the Node server to `GET {nightscoutUrl}/api/v1/entries/sgv.json?...`
- **Date filtering**: `?find[dateString][$gte]=2026-03-12T00:00:00Z`
- **Auth**: Token as query param `?token=xxx` or header `api-secret: SHA1(secret)`
- **Response**: `{ _id, sgv, dateString, date, direction, type }` — `sgv` is BG in mg/dL
- **Polling**: Fetch every 5 minutes when app is active, cached in React state, with server-held Nightscout auth

### OpenAI Vision API (Carb Estimation)
- **API surface**: OpenAI Chat Completions with image input + Structured Outputs, called from the server only
- **Endpoint**: browser calls local `POST /api/openai/estimate`, server calls `POST https://api.openai.com/v1/chat/completions`
- **Model**: `gpt-4o-mini` by default, configurable on the server via environment variable
- **Request storage**: Send requests with `store: false` so the completion is not stored for distillation/evals
- **Flow**:
  1. User captures photo → stored as Blob
  2. Browser sends photo data to the local Node API
  3. Server sends the request to OpenAI with the protected API key
  4. Server parses and returns structured JSON to the browser
- **System prompt**: "You are a nutrition analysis assistant for a Type 1 diabetic. Given a photo of a meal, identify the foods visible, estimate portion sizes, and provide a total carbohydrate estimate in grams. Return JSON: `{ foods: [{ name, estimatedPortionG, estimatedCarbsG }], totalCarbsG, confidence: 'low'|'medium'|'high', notes: string }`. Be conservative — underestimating carbs is dangerous for T1D insulin dosing. If uncertain, say so."

## PWA Configuration

### Web App Manifest
```json
{
  "name": "Diabetes Meal Tracker",
  "short_name": "MealTracker",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0f766e",
  "icons": [
    { "src": "/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable" }
  ]
}
```

### Service Worker (via vite-plugin-pwa)
- **Mode**: `injectManifest` with a custom `src/sw.ts` service worker
- **Precache**: All built assets (JS, CSS, HTML, icons)
- **Runtime caching**:
  - Nightscout API: NetworkFirst, 5-min TTL
  - Food APIs: StaleWhileRevalidate, 24h TTL
  - OpenAI API: NetworkOnly (no caching)
- **Offline**: Full app shell works offline. Meal logging works offline. Food search and AI estimation require network (show clear offline indicators).
- **Notification hooks**: The service worker handles `periodicsync` reminder checks and `notificationclick` deep-linking back into the app.

### Notifications & Reminders
- Request `Notification.permission` on first launch
- **Foreground**: `useNotifications.ts` runs a 30s interval while the app is visible and shows due reminder notifications.
- **Background**: `periodicSync` API (when supported) wakes the custom service worker every ~15min to check reminders.
- **Fallback**: If `periodicSync` unavailable, reminders only work when app is in foreground (documented limitation)

## Project Structure
```
diabetes-managment/
├── docs/
│   └── PLAN.md              # This file
├── server/
│   ├── index.mjs            # Node API server + static asset serving
│   ├── config.mjs           # Server env configuration
│   ├── openai.mjs           # Server-side OpenAI estimation
│   ├── nightscout.mjs       # Server-side Nightscout proxy
│   ├── foodSearch.mjs       # Server-side Open Food Facts + USDA search
│   └── errors.mjs
├── .env.example             # Example server-side environment variables
├── public/
│   └── icon.svg
├── src/
│   ├── main.tsx              # React entry + router setup
│   ├── App.tsx               # Layout shell (bottom nav + router outlet)
│   ├── db.ts                 # Dexie database definition
│   ├── styles.css            # Tailwind entry + app-level styles
│   ├── types.ts              # TypeScript interfaces for all models
│   ├── vite-env.d.ts
│   ├── hooks/
│   │   ├── useMeals.ts       # CRUD for meals (useLiveQuery)
│   │   ├── useMealFoods.ts   # mealFoods draft + persistence helpers
│   │   ├── useFoodSearch.ts  # Debounced food search through the local API
│   │   ├── useObjectUrl.ts   # Blob -> object URL lifecycle helper
│   │   ├── useSettings.ts    # Local-only settings + legacy secret scrubbing
│   │   ├── useServerConfig.ts # Server integration status
│   │   ├── useNightscout.ts  # Fetch + poll BG data through the local API
│   │   ├── useCamera.ts      # Camera capture via MediaDevices API
│   │   └── useNotifications.ts # Permission + scheduling
│   ├── utils/
│   │   ├── date.ts           # Date formatting helpers
│   │   └── images.ts         # Thumbnail + frame capture helpers
│   ├── services/
│   │   ├── foodSearch.ts     # Browser client for the local food-search API
│   │   ├── nightscout.ts     # Browser client for the local Nightscout API
│   │   ├── openaiVision.ts   # Browser client for server-side OpenAI estimation
│   │   ├── serverApi.ts      # Shared local API helpers
│   │   └── exportImport.ts   # JSON export/import of full DB
│   ├── views/
│   │   ├── Dashboard.tsx
│   │   ├── FoodSearch.tsx    # Standalone food search view
│   │   ├── MealForm.tsx      # New + Edit meal
│   │   ├── MealHistory.tsx
│   │   ├── MealDetail.tsx
│   │   ├── BGView.tsx
│   │   └── Settings.tsx
│   └── components/
│       ├── BottomNav.tsx
│       ├── FoodSearchPanel.tsx # Reusable search + portion UI
│       ├── FoodResultCard.tsx # Food search result item
│       ├── MealCard.tsx       # Meal summary for lists
│       ├── PhotoCapture.tsx   # Camera/file input UI
│       ├── BGChart.tsx        # SVG BG graph
│       ├── CarbEstimateCard.tsx # AI estimate with adjustment
│       ├── ReminderForm.tsx
│       └── OfflineIndicator.tsx
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── CLAUDE.md
```

## Implementation Phases

### Phase 1: Scaffold + Core Meal Logging (MVP)
**Goal**: Installable PWA that logs meals with manual carb entry and shows history.

1. Initialize: `npm create vite@latest . -- --template react-ts`
2. Install deps: `dexie dexie-react-hooks react-router-dom vite-plugin-pwa tailwindcss`
3. Configure `vite.config.ts` with PWA plugin (manifest, basic service worker)
4. Define Dexie database schema (`src/db.ts`) and TypeScript types (`src/types.ts`)
5. Build `App.tsx` layout shell with bottom navigation (Dashboard, History, Settings)
6. Build `MealForm.tsx` — timestamp, description, manual carb count, save to IndexedDB
7. Build `Dashboard.tsx` — today's meals via `useLiveQuery`, daily carb total
8. Build `MealHistory.tsx` — all meals grouped by date, edit/delete
9. Build `Settings.tsx` — placeholder for future settings
10. Add PWA manifest + placeholder icons, verify installability on Android

**Milestone**: Install on Android, log a meal offline, data persists across restarts.

### Phase 2: Camera + Photo Storage
**Goal**: Capture and store meal photos.

1. Build `useCamera.ts` hook — `getUserMedia` with rear camera + file input fallback
2. Build `PhotoCapture.tsx` — live viewfinder, capture, preview, retake
3. Generate thumbnails client-side (OffscreenCanvas, 200px wide)
4. Store full photo + thumbnail as Blobs in meals table
5. Integrate into `MealForm.tsx`, display in lists and detail view

**Milestone**: Take a photo of lunch, see it in meal history.

### Phase 3: Food Database Search
**Goal**: Search foods and calculate carbs from portions.

1. Build `services/foodSearch.ts` — parallel OFF + USDA queries, normalized results
2. Build `useFoodSearch.ts` hook — debounced input, merged/deduplicated results
3. Build `FoodSearch.tsx` view + `FoodResultCard.tsx`
4. Portion input modal — enter grams/servings, calculate carbs
5. Save to `mealFoods` table, auto-sum carbs in `MealForm.tsx`
6. Cache searched foods in `foods` table

**Milestone**: Search "banana", select it, enter 120g, see 25.8g carbs auto-calculated.

### Phase 4: AI Carb Estimation (OpenAI Vision)
**Goal**: Photo → AI carb estimate → user adjustment.

1. Build `services/openaiVision.ts` — blob to base64, OpenAI API call, structured response parsing
2. Build `CarbEstimateCard.tsx` — itemized results, editable carbs, confidence badge
3. Integrate into `MealForm.tsx` — "Estimate Carbs with AI" button after photo capture
4. Add OpenAI API key + default model fields to Settings (masked display)

**Milestone**: Snap photo of pasta, get "~65g carbs (medium confidence)", adjust to 70g, save.

### Phase 5: Nightscout Integration
**Goal**: Display BG data alongside meals.

1. Build `services/nightscout.ts` — fetch SGV entries with auth
2. Build `useNightscout.ts` hook — fetch + poll every 5min
3. Build `BGChart.tsx` — SVG line chart with target range + meal markers
4. Build `BGView.tsx` — full chart + current reading + trend arrow
5. Add BG widget to Dashboard
6. Add Nightscout config to Settings with "Test Connection"

**Milestone**: See Dexcom G7 readings on a graph with meal markers overlaid.

### Phase 6: Reminders & Notifications
**Goal**: Configurable meal and water reminders.

1. Build `useNotifications.ts` — permission request, foreground interval check
2. Build `ReminderForm.tsx` — type, time, days, toggle
3. Reminder CRUD list in Settings
4. Service worker `periodicSync` for background notifications

**Milestone**: Get a "Time to drink water" notification at 2pm.

### Phase 7: Export/Import & Polish
**Goal**: Data backup and production-quality UX.
**Status**: Complete in the current codebase, with manual device/runtime verification still pending.

1. Export: all tables to JSON (photos as base64), file download. Option to export without photos.
2. Import: upload JSON, validate structure, write to Dexie with confirmation
3. Offline indicators, loading skeletons, empty states, error boundaries
4. Accessibility: ARIA labels, keyboard navigation, contrast

**Milestone**: Export data, clear app, import, everything restored.

## Build & Run Commands

### Development
```bash
npm install              # install dependencies
npm run dev:server       # local Node API server (defaults to http://127.0.0.1:8787)
npm run dev              # Vite dev server with HMR (localhost:5173, proxies /api to 127.0.0.1:8787)
npm run dev:server:lan   # bind the Node API server to 0.0.0.0 for phone/LAN testing
npm run dev:lan          # Vite dev server on LAN with HMR, still proxies /api locally
npm run build            # type-check, build the frontend, and syntax-check the Node server
npm run preview          # serve dist/ and /api from the local Node server
npm run preview:lan      # serve dist/ and /api on LAN from the local Node server
docker build -t diabetes-meal-tracker .  # build the production container
```

### Server Environment
```bash
cp .env.example .env    # local starting point for server-side secrets
npm run dev:server      # auto-loads .env and optional .env.local
npm run preview         # auto-loads .env and optional .env.local
```

The production runtime is now a same-origin Node server that serves both the built SPA and the protected `/api/*` endpoints. Local development auto-loads `.env` and `.env.local` (`.env.local` overrides `.env`, while real shell env vars still win); real deployment should still set environment variables on the server host or container platform instead of exposing them to the browser.

See [DEPLOYMENT.md](/home/tal/diabetes-managment/docs/DEPLOYMENT.md) for the production deployment runbook, environment variables, Docker flow, HTTPS notes, and launch checklist.

For phone testing on the same Wi-Fi, use the LAN scripts above and open `http://<your-computer-LAN-IP>:5173` for HMR or `http://<your-computer-LAN-IP>:8787` for the built preview server. The `Upload photo` button can still launch the mobile camera via file input; the live in-page camera preview still requires `https://` or `localhost`.

## Verification Checklist
- [ ] Install PWA on Android, log a meal offline, verify persistence
- [ ] Capture meal photo, see thumbnail in history
- [ ] Scan a packaged food barcode on phone, add the label serving, and verify carb rollup
- [ ] Search foods, add with portions, verify carb calculation
- [ ] Run AI estimation on an unpackaged meal photo, adjust carbs, save
- [ ] Connect Nightscout, verify BG chart updates every 5min
- [ ] Set a reminder, verify notification fires
- [ ] Export data, clear, import, verify full restoration
- [ ] Test offline mode — meal logging works, search/AI show offline indicator
- [ ] Verify server-side secrets are set only in environment variables, not in browser storage
- [ ] Verify `npm run preview` serves both the app shell and protected `/api/*` endpoints

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Same-origin Node API server | Keeps OpenAI, Nightscout, and USDA secrets off the client while still serving a single deployable app origin. |
| Dexie.js over raw IndexedDB | Typed schemas, migrations, `useLiveQuery` hook for reactive UI. |
| Dual food search (OFF + USDA) | OFF has better branded food coverage; USDA has precise nutrient data for whole foods. |
| Custom SVG chart (no library) | ~100 lines vs 200-400KB for Chart.js/Recharts. Can add uPlot later if needed. |
| Photos as Blobs in IDB | Simpler than File System Access API. Well-supported on Android Chrome. Export offers "without photos" option for large datasets. |
| OpenAI `gpt-4o-mini` for vision | Supports image input plus structured JSON output, and now runs server-side so the API key is not shipped to the browser. |
