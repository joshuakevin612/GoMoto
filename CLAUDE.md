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
One scroll story on a single canvas, separate from `DashboardLayout`: People (dark stage, spotlight reveal), Vehicles (pale studio, comes apart, parts take their danger colour), States (relief map covered in grains).
- **One measure everywhere**: claims paid per ₹100 of premium. `public/analytics/risk.json` is built by `node scripts/build-risk.mjs` from `data/*.csv`. Groups under 300 claims are marked rough and never chosen as the default.
- `story.ts` holds the timeline: `BEATS` (scene), `WORDS` (text blocks, matched to `data-words` in `AnalyticsApp.tsx`), `CHAPTERS` (menu targets). Scroll-driven things are pure functions of `story.t`; only changing the subject runs on time.
- `store.ts`: `person`/`vehicle` are the choice, `shownPerson`/`shownVehicle` follow once the model is on stage. Text uses the shown ones so words and picture agree.
- `risk.ts` `danger()` is the only colour scale; colour means danger and nothing else. It must return comma-separated `rgb()`, since three.js cannot parse the space-separated form.
- `scene/land.ts` builds the relief from `india.json`; `scene/Vehicle.tsx` `APART` sets where each part travels.
- Models: `scripts/prepare-people.mjs` and `scripts/prepare-vehicles.mjs` (cut lines in `vehicle-parts.mjs`, nodes named after `claim_parts.csv` part ids) read git-ignored `model-src/analytics/`.
- `find.ts` is the search box: local rules, plus Gemini if `VITE_GEMINI_API_KEY` is set (only the list of names is sent).
- Credits and licences: `ASSETS.md` and `Credits.tsx` (CC-BY, keep both in step).

## Demo dataset and Unity app (outside `src/`)

- `scripts/generate-data.mjs` is standalone Node (no deps) that writes `data/policies.csv`, `claims.csv`, `claim_parts.csv`, `meta.json`: ~40k Indian policies and ~9.5k claims with planted patterns (age/gender U-shaped risk, Chennai Oct-Dec floods, EV repair cost, night theft in Delhi NCR, hail on roofs). It uses a **fixed "today" (2026-12-15)** so output is deterministic, unlike `mock.ts`. `data/` is git-ignored; regenerate it.
- A Unity 6 (HDRP) prototype of the same three pieces lives in the sibling folder `../GoMotoApp` (separate project, **not in this repo**); the web Analytics section above is the version being carried forward. The Dashboard pages do not use this dataset; Analytics does (via `risk.json`).

## Gotchas
- `dist/`, `model-src/`, `data/`, `*.tsbuildinfo` and `.env*` are git-ignored.
- Currency/locale for the whole dashboard is one switch in `src/dashboard/format.ts` (`CURRENCY = 'USD'`, `LOCALE = 'en-US'`); the web dashboard still uses the original USD sample data, only the generator and Unity app use INR and Indian data.
