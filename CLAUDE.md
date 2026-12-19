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
- Realism comes from Poly Haven photo assets in `public/landing/` (backdrop `sky.webp`, lighting `light.hdr`, ground scans), built by `node scripts/prepare-landing-assets.mjs` from `model-src/polyhaven/`. `SKY_TURN` in `Trackside.tsx` and `SUN` in `Scene.tsx` must agree on the sun's direction. `surfaces.ts` `natural()` hides texture tiling.
- The car is `public/models/rb22.glb` (CC-BY, Tyler_Dave), produced from `model-src/rb22.glb` by `scripts/prepare-model.mjs`, which re-frames it (nose +X, ground y=0), splits it into named part nodes and compresses it. `car/parts.ts` defines each part's anchor, explode offset and label. `car/CarModel.tsx` assigns meshes to parts (by node name, `modelConfig.ts` overrides, else nearest anchor) and applies the explode. `F1Car.tsx` is the code-built fallback when the GLB is missing. Add `?parts` to the URL to colour the model by part when checking the split.

### Dashboard data flow
- `data/mock.ts`: seeded generator (`mulberry32`) producing `SEED_POLICIES`/`SEED_CLAIMS`, plus reference lists and aggregates. Dates are relative to the real today (`TODAY`), so the data "moves" each day. Policy status is always derived from dates (`policyStatus`), never stored.
- `data/store.tsx`: `DataProvider`/`useData()` holds the editable copy. Edits persist to `localStorage` under key `gomoto:data:v1` and are revived with Date parsing; there is no backend. Changing the data shape means bumping the key and updating `revive()`. Deletes go through `withUndo` (notice bar with undo).
- `data/derive.ts`: pure views over `(policies, claims)` for Vehicles/Customers/Reports and the CSV exports. Pages call these inside `useMemo`.
- Charts use Recharts (`charts.tsx`). Recharts needs literal colours, so `VIZ` in `ui.tsx` **mirrors the CSS tokens in `index.css` by hand**: change both together.
- Transitions/ripples/sliding nav indicator live in `motion.ts` and the CSS; pages animate via a `--i`/`--r` CSS variable cascade.

### Analytics (`/analytics`, `src/analytics/`)
Full-screen react-three-fiber app, separate from `DashboardLayout`, with three pieces driven by one shared weather/time rig:
- **People** (`scene/People.tsx`, `Humanoid.ts`): carousel of procedural jointed people on a white stage; spotlight colour = risk; idle loops and weather reactions live in `Humanoid.ts` (`buildLoop`, `weatherPose`).
- **Cars** (`scene/Car.tsx`, `vehicle.ts`): procedural vehicles whose part ids match `claim_parts.csv`; split-apart + thermal heat map; damaged parts flicker/rattle/stall in proportion to their cost share.
- **States** (`scene/MapPiece.tsx`): India states as glass reservoirs filled by claims paid / premium (monthly premium = annual / 12); above 100% they overflow. Needs `public/analytics/india.json`.
- `data.ts` reads `public/analytics/agg.json` (aggregates only), built by `node scripts/build-analytics.mjs` from `data/*.csv`. `ai.ts` calls Gemini if `VITE_GEMINI_API_KEY` is set (aggregates only, model only picks a scene config) and otherwise uses a local rule engine. State lives in `store.ts` (tiny external store, `useApp(selector)`, `setApp(patch)`).
- Credits and licences: `ASSETS.md`.

## Demo dataset and Unity app (outside `src/`)

- `scripts/generate-data.mjs` is standalone Node (no deps) that writes `data/policies.csv`, `claims.csv`, `claim_parts.csv`, `meta.json`: ~40k Indian policies and ~9.5k claims with planted patterns (age/gender U-shaped risk, Chennai Oct-Dec floods, EV repair cost, night theft in Delhi NCR, hail on roofs). It uses a **fixed "today" (2026-12-15)** so output is deterministic, unlike `mock.ts`. `data/` is git-ignored; regenerate it.
- A Unity 6 (HDRP) prototype of the same three pieces lives in the sibling folder `../GoMotoApp` (separate project, **not in this repo**); the web Analytics section above is the version being carried forward. The Dashboard pages do not use this dataset; Analytics does (via `agg.json`).

## Gotchas
- `dist/`, `model-src/`, `data/`, `*.tsbuildinfo` and `.env*` are git-ignored.
- Currency/locale for the whole dashboard is one switch in `src/dashboard/format.ts` (`CURRENCY = 'USD'`, `LOCALE = 'en-US'`); the web dashboard still uses the original USD sample data, only the generator and Unity app use INR and Indian data.
