# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```powershell
npm run dev        # Vite dev server on :5173 (also the "gomoto" entry in .claude/launch.json)
npm run build      # tsc -b && vite build; the type-check is the only static check
npm run preview    # serve the production build
node scripts/generate-data.mjs [--policies 40000] [--out data]   # Indian demo dataset (see below)
node scripts/prepare-model.mjs # one-off: model-src/rb22.glb -> public/models/rb22.glb
```

There is no test runner or linter configured. `tsc` (strict) is the correctness gate.

## Architecture

Single Vite + React 19 + TypeScript app with Tailwind v4 (`@tailwindcss/vite`, design tokens in `src/index.css`). Two unrelated halves behind `src/App.tsx`:

- `/` is the **landing page** (`src/landing/`): a react-three-fiber scene driven by `ScrollControls`.
- `/dashboard/*` is the **motor insurance dashboard** (`src/dashboard/`): Overview, Policies, Claims, Vehicles, Customers, Reports, nested under `DashboardLayout`.

### Landing page
- Every animation is a **pure function of scroll offset** (`timeline.ts`: `PHASES`, `phasesAt(t)`), so scrolling up plays it in reverse. Add motion by extending `PHASES`, not with time-based animation.
- Scroll feel lives at the top of `timeline.ts`: `PAGES` (length), `DAMPING` (glide), `MAX_SPEED` (cap on playback speed however hard the wheel is spun). Leave gaps between `PHASES` so each finished picture holds still.
- Captions are pinned DOM (`Captions` in `LandingPage.tsx`), faded by `CaptionDriver` in `Scene.tsx` from `CAPTIONS`; they do not scroll past.
- **Night track**, lit like the Analytics stage: one warm `Spotlight` over the stop (beam drawn with the shared haze shader in `src/scene/shaft.ts`), a faint `Moon` rim, glowing mast heads, and the Poly Haven sunset photo (`sky.webp`, `light.hdr`, built by `node scripts/prepare-landing-assets.mjs`) darkened to moonlight (`SKY_LEVEL`, tint in `Trackside.tsx`; `HAZE` is the stage black). `surfaces.ts` `natural()` hides texture tiling.
- **Camera, not car**: the car drives in and then never spins. `CameraRig` in `Scene.tsx` films it in the car's own frame at the stop (`HERO`, `ARRIVE`, `ORBIT`, `ABOVE`), and `SHIFT` is a lens shift (`setViewOffset`) that keeps the car clear of each caption.
- The car is `public/models/rb22.glb` (CC-BY, Tyler_Dave), produced from `model-src/rb22.glb` by `scripts/prepare-model.mjs`, which re-frames it (nose +X, ground y=0), splits it into named part nodes and compresses it. `car/parts.ts` defines each part's anchor, explode offset and label. `car/CarModel.tsx` assigns meshes to parts (by node name, `modelConfig.ts` overrides, else nearest anchor) and applies the explode. `F1Car.tsx` is the code-built fallback when the GLB is missing. Add `?parts` to the URL to colour the model by part when checking the split.

### Dashboard data flow
- `data/mock.ts`: seeded generator (`mulberry32`) producing `SEED_POLICIES`/`SEED_CLAIMS`, plus reference lists and aggregates. Dates are relative to the real today (`TODAY`), so the data "moves" each day. Policy status is always derived from dates (`policyStatus`), never stored.
- `data/store.tsx`: `DataProvider`/`useData()` holds the editable copy. Edits persist to `localStorage` under key `gomoto:data:v2` and are revived with Date parsing; there is no backend. Changing the data shape means bumping the key and updating `revive()`. Deletes go through `withUndo` (notice bar with undo).
- `data/derive.ts`: pure views over `(policies, claims)` for Vehicles/Customers/Reports and the CSV exports. Pages call these inside `useMemo`.
- **Colour scheme ("night stage")**, shared by all three halves: stage black `#0A1416`, one interface accent **Lamp** `#F2C98A` (current page, primary button, focus, logo "GO"), and red/amber/green only for cost and risk. The Dashboard defaults to night; `theme.ts` holds the night/light toggle (localStorage `gomoto:theme`, `data-theme` on `.dash`). Light values are the `@theme` tokens in `index.css`; `.dash:not([data-theme="light"])` overrides them. Headings use `font-head` (Archivo, as in Analytics).
- Charts use Recharts (`charts.tsx`). Recharts needs literal colours, so `useViz()` in `theme.ts` **mirrors the CSS tokens in `index.css` by hand**, one set per theme: change both together.
- Transitions/ripples/sliding nav indicator live in `motion.ts` and the CSS; pages animate via a `--i`/`--r` CSS variable cascade.

### Analytics (`/analytics`, `src/analytics/`)
Three screens on one canvas, switched by the top menu (no scrolling between them), separate from `DashboardLayout`: People and Vehicles stand on the same dark theatre stage under a spotlight; States is a map of India where every state is a pit of grains.
- **One measure everywhere**: claims paid per ₹100 of premium. `public/analytics/risk.json` is built by `node scripts/build-risk.mjs` from `data/*.csv`. Groups under `ENOUGH` (120) claims are marked rough and never chosen as the default; small states are credibility-blended towards the national rate (`raw` keeps the unblended one).
- `story.ts`: `story.screen` and `story.t` (0..1, that screen's own scroll; `PAGES` per screen). `BEATS` and `WORDS` (tagged with their screen, matched to `data-words` in `AnalyticsApp.tsx`). Within a screen everything is a pure function of `story.t`. Picking a new person or vehicle calls `rewind()`: the scroll goes back to 0 and `story.fast` winds the scene back quickly, so the stage goes dark and the next vehicle arrives whole. The States map sinks in on time (`mapView.sink`), not on scroll.
- `scene/Theatre.tsx` owns the stage, floor and lights; Person/Vehicle write `stage` (house, reach, height, rate) each frame and must stay mounted before it. The spotlight is tinted by liability.
- `store.ts`: `person`/`vehicle` are the choice, `shownPerson`/`shownVehicle` follow once the model is on stage. Text uses the shown ones so words and picture agree.
- `risk.ts` `danger()` is the only colour scale: green (cheap) through amber to red (liability). Colour means danger and nothing else. It must return comma-separated `rgb()`, since three.js cannot parse the space-separated form.
- `scene/land.ts` builds the pits from `india.json` (deeper and fuller for costlier states); `scene/Vehicle.tsx` `APART`, `APART_BIKE`, `APART_AUTO` set where each part travels.
- Models: `scripts/prepare-people.mjs` and `scripts/prepare-vehicles.mjs` read git-ignored `model-src/analytics/sf/<id>/scene.gltf` (Sketchfab downloads). Vehicle cut rules are in `vehicle-parts.mjs`: cars by the maker's group names, then the body shell by measured panel lines; bikes and the auto by position. Nodes are named after `claim_parts.csv` part ids.
- `find.ts` is the search box: local rules, plus Gemini if `VITE_GEMINI_API_KEY` is set (only the list of names is sent).
- Credits and licences: `ASSETS.md` and `Credits.tsx` (all models CC-BY, keep both in step).

## Demo dataset and Unity app (outside `src/`)

- `scripts/generate-data.mjs` is standalone Node (no deps) that writes `data/people.csv`, `policies.csv`, `claims.csv`, `claim_parts.csv`, `meta.json`: 30k Indian people (about 1 in 8 with a second vehicle), ~34.5k policies and ~4.7k claims across all 34 states/UTs on the map, with real RTO plates, cities and Indian models, and planted patterns (age/gender U-shaped risk, monsoon and Chennai Oct-Dec floods, fog in the north, EV repair cost, night theft in Delhi NCR, hail on roofs). It uses a **fixed "today" (2026-12-15)** so output is deterministic, unlike `mock.ts`. `data/` is git-ignored; regenerate it.
- A Unity 6 (HDRP) prototype of the same three pieces lives in the sibling folder `../GoMotoApp` (separate project, **not in this repo**); the web Analytics section above is the version being carried forward. The Dashboard pages do not use this dataset; Analytics does (via `risk.json`).

## Type
Two typefaces site-wide: **Archivo** (headings, big figures, the `wordmark`) and **Geist** (everything else); no monospace. The scale is the `.wordmark`, `.t-display`, `.t-heading`, `.t-lead`, `.t-label` classes at the end of `index.css`.

## Gotchas
- `dist/`, `model-src/`, `data/`, `*.tsbuildinfo` and `.env*` are git-ignored.
- Currency/locale for the whole dashboard is one switch in `src/dashboard/format.ts` (`CURRENCY = 'INR'`, `LOCALE = 'en-IN'`, so short figures read in lakh and crore). The dashboard's own seed in `mock.ts` is Indian too (names, RTO plates, makes), separate from the generator; its localStorage key is `gomoto:data:v2`.
