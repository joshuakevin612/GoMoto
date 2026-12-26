# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```powershell
npm run dev        # Vite dev server on :5173 (also the "gomoto" entry in .claude/launch.json)
npm run build      # tsc -b && vite build; the type-check is the only static check
npm run preview    # serve the production build
node scripts/generate-data.mjs [--out data]   # Indian demo dataset (see below)
node scripts/build-risk.mjs    # data/*.csv -> public/analytics/risk.json
node scripts/prepare-vehicles.mjs landing   # one-off: the landing page's Scorpio-N -> public/models/scorpio-n.glb
```

There is no test runner or linter configured. `tsc` (strict) is the correctness gate.

## Architecture

Single Vite + React 19 + TypeScript app with Tailwind v4 (`@tailwindcss/vite`, design tokens in `src/index.css`). Two unrelated halves behind `src/App.tsx`:

- `/` is the **landing page** (`src/landing/`): a react-three-fiber scene driven by `ScrollControls`.
- `/dashboard/*` is the **car insurance dashboard** (`src/dashboard/`): Overview, Customers, Policies, Cars, Claims, Reports, nested under `DashboardLayout`.

The whole project is **car insurance, Indian cars only** (Maruti Suzuki, Tata, Mahindra): no two-wheelers or other vehicles anywhere. `src/shared/india.ts` holds the makes and models, cities, RTO codes, names, and the Aadhaar and plate helpers used by both the app and the scripts. Node imports it directly, so keep it to erasable TypeScript.

### Landing page
One night drive in a Scorpio-N: parked, street lamps, monsoon rain, fog, a stop where the car comes apart, then dawn.
- Every movement is a **pure function of scroll offset** (`timeline.ts`: `PHASES`, `CAPTIONS`, `moodAt(t)` for weather, light and breakdown, `travel(t)` for metres driven), so scrolling up plays it in reverse. Only falling rain and drifting haze use the clock, and they hold still under reduced motion. Scroll feel: `PAGES`, `DAMPING`, `MAX_SPEED`.
- **The car never moves; the road does.** `Highway.tsx` slides road, lamps, trees and signs past by `travel(t)`. `Weather` runs first each frame and writes `now`, which everything else reads. Two real spotlights leapfrog down the lamp row; the wet road is drei's reflector with its last shader step replaced.
- **Camera**: `KEYS` in `Scene.tsx` is one move round the car whose angle only grows; `shift` is a lens shift that keeps the car clear of the words. The median's shrubs start 5.6 m to the car's right (-x), trees about 15 m to its left: keep the camera inside those.
- Captions are pinned DOM, revealed by a light sweep (a mask driven by `--in`/`--out`, `landing.css`).
- `Scorpio.tsx` lights and dismantles the car using `src/scene/apart.ts`, shared with Analytics; the part percentages come from `risk.json`. The flood, fog and part figures in the captions must match the dataset: recheck them if it is regenerated with new rules.

### Dashboard data flow
- **Customer first**: a `Customer` is keyed by Aadhaar number and owns many `PolicyRecord`s (policy id), each holding one `car`; a `ClaimRecord` points at a policy id. `join()` in `data/mock.ts` adds holder and car for the pages. Sample Aadhaar numbers deliberately fail the official checksum, so none can be a real person's.
- `data/mock.ts`: seeded generator (`mulberry32`) producing `SEED`, plus `MAKES`, `modelsOf`, `quotePremium` and aggregates. Dates are relative to the real today (`TODAY`), so the data "moves" each day. Policy status is always derived from dates (`policyStatus`), never stored.
- `data/store.tsx`: `DataProvider`/`useData()` holds the editable copy. Edits persist to `localStorage` under key `gomoto:data:v3` (older keys are cleared) and are revived with Date parsing; there is no backend. Changing the data shape means bumping the key and updating `revive()`. Deletes go through `withUndo` (notice bar with undo).
- `data/derive.ts`: pure views over `(customers, policies, claims)` for Cars/Customers/Reports and the CSV exports. Pages call these inside `useMemo`.
- **Colour scheme ("night stage")**, shared by all three halves: stage black `#0A1416`, one interface accent **Lamp** `#F2C98A` (current page, primary button, focus, logo "GO"). **Green, amber and red belong to Analytics alone** (People, Cars, States and the Matrix), where they mean cost. The Dashboard has no good or bad colours: statuses are plain words (`StatusTag`), premium is Lamp, claims are the cool grey `--color-cool`, and what is over break-even is lit. The landing page's sign and trees are kept off green for the same reason. The Dashboard defaults to night; `theme.ts` holds the toggle (localStorage `gomoto:theme`, `data-theme` on `.dash`). Light values are the `@theme` tokens in `index.css`; `.dash:not([data-theme="light"])` overrides them.
- Charts are hand-made SVG/CSS in `charts.tsx` using the CSS tokens directly: `Year` (premium and claims, edge to edge, threads between them; picking a month drives the Overview's big figure) and `Bars` (amounts with a proportion line).
- Motion lives in `motion.ts` and `index.css`: pages change with a headlight sweep (`--beam` mask), figures roll on `Odometer` reels, plates use `Plate` (green for electric cars). No ripples, cursor glows, pulsing dots or fade-up cascades.
- **Background**: `Backdrop.tsx` (plain WebGL at half size) is slow, soft fog with no lines or edges, which hurries for a moment on a page change and is a still picture under reduced motion. Nothing sits in a panel or card on top of it.
- Headings rise from behind an edge once (`Rise`), hairlines draw themselves (`.rule`), and rows not under the pointer step back.
- Keep pages spare: wide gaps between sections, two-line lead cells (`Lead`) instead of extra columns, no subtitles under headings, no stat tiles above tables, only the columns people scan. New demo claims arrive only if switched on at the foot of the page (`Live.tsx`). "Reset sample data" appears beside it (and in the Find palette) once anything has been edited; use it between demos.

### Analytics (`/analytics`, `src/analytics/`)
Four screens on one canvas, switched by the top menu (no scrolling between them), separate from `DashboardLayout`: People and Cars stand on the same dark theatre stage under a spotlight; States is a map of India where every state is a pit of grains; The Matrix takes one state (or all of India) and compares age, gender and type of car inside it.
- **One measure everywhere**: claims paid per ₹100 of premium. `public/analytics/risk.json` is built by `node scripts/build-risk.mjs` from `data/*.csv`. Groups under `ENOUGH` (120) claims are marked rough and never chosen as the default; small states are credibility-blended towards the national rate (`raw` keeps the unblended one).
- **The Matrix**: `matrix.ts` (layout, labels, the ratio height scale), `MatrixScreen.tsx` (state name as a select, map picker, tabs, reading line, keyboard board, hidden table), `scene/Terrain.tsx`. A state is chosen, never an axis. The comparison is **one continuous sheet of light threads, never separate boxes**: height and colour (green to red, `SCALE`) are the cost, a monotone curve runs through the real values (they sit at `(i + 0.5) / n`), and the page lays out two columns (left: state, map, reading; right: tabs, colour key, sheet) and `frameSheet()` in `scene/figures.ts` fits the camera to the `.mx-frame` element, facing the sheet squarely so its column names stand on one level line; move the frame in CSS, never the camera; every vertex is on a critically damped spring, so a change of state or comparison is a swell through one surface. The thread through the chosen row is lit and carries the figures. `figures.ts` holds the labels, which the scene moves. Small samples are blended towards India's figure (`CELL_CREDIBLE` in `build-risk.mjs`) and called a rough guide under 120 claims.
- `story.ts`: `story.screen` and `story.t` (0..1, that screen's own scroll; `PAGES` per screen). `BEATS` and `WORDS` (tagged with their screen, matched to `data-words` in `AnalyticsApp.tsx`). Within a screen everything is a pure function of `story.t`. Picking a new person or vehicle calls `rewind()`: the scroll goes back to 0 and `story.fast` winds the scene back quickly, so the stage goes dark and the next vehicle arrives whole. The States map sinks in on time (`mapView.sink`), not on scroll.
- `scene/Theatre.tsx` owns the stage, floor and lights; Person/Vehicle write `stage` (house, reach, height, rate) each frame and must stay mounted before it. The spotlight is tinted by liability.
- `store.ts`: `person`/`vehicle` are the choice, `shownPerson`/`shownVehicle` follow once the model is on stage. Text uses the shown ones so words and picture agree.
- `risk.ts` `danger()` is the colour scale across Analytics: green (cheap) through amber to red (liability). There, colour means danger and nothing else. It must return comma-separated `rgb()`, since three.js cannot parse the space-separated form.
- `scene/land.ts` builds the pits from `india.json` (deeper and fuller for costlier states); `src/scene/apart.ts` sets where each part travels.
- Models: `scripts/prepare-people.mjs` and `scripts/prepare-vehicles.mjs` read git-ignored `model-src/analytics/sf/<id>/scene.gltf` (Sketchfab downloads). Vehicle cut rules are in `vehicle-parts.mjs`: by the maker's group names, then the body shell by measured panel lines. Nodes are named after `claim_parts.csv` part ids.
- `find.ts` is the search box: local rules, plus Gemini if `VITE_GEMINI_API_KEY` is set (only the list of names is sent).
- Credits and licences: `ASSETS.md` and `Credits.tsx` (all models CC-BY, keep both in step).

## Demo dataset and Unity app (outside `src/`)

- `scripts/generate-data.mjs` is standalone Node (no deps) that writes `data/people.csv`, `policies.csv`, `claims.csv`, `claim_parts.csv`, `meta.json`: 48,000 people keyed by Aadhaar number, 63,558 policies and 13,586 claims across all 34 states/UTs on the map, with real RTO plates, cities and Indian cars, and planted patterns (age/gender U-shaped risk, monsoon and Chennai Oct-Dec floods, fog in the north, EV repair cost, night theft in Delhi NCR, hail on roofs). It uses a **fixed "today" (2026-12-15)** so output is deterministic, unlike `mock.ts`. `data/` is git-ignored; regenerate it.
- A Unity 6 (HDRP) prototype of the same three pieces lives in the sibling folder `../GoMotoApp` (separate project, **not in this repo**); the web Analytics section above is the version being carried forward. The Dashboard pages do not use this dataset; Analytics does (via `risk.json`).

## Type
**Host Grotesk** is the voice of the whole site, light (300 to 400) when large and regular when small; **Archivo** is only the `wordmark` and number plates (`--font-display`). No monospace. The scale is the `.wordmark`, `.t-display`, `.t-heading`, `.t-lead`, `.t-label` classes near the end of `index.css`, plus `.figure` for the big numbers.

## Gotchas
- `dist/`, `model-src/`, `data/`, `*.tsbuildinfo` and `.env*` are git-ignored.
- Currency/locale for the whole dashboard is one switch in `src/dashboard/format.ts` (`CURRENCY = 'INR'`, `LOCALE = 'en-IN'`, so short figures read in lakh and crore). The dashboard's own seed in `mock.ts` is Indian too (names, RTO plates, makes), separate from the generator; its localStorage key is `gomoto:data:v3`.
