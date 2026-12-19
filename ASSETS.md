# Assets and credits

Everything is generated in code unless listed here.

| Asset | Where | Source | Licence |
|---|---|---|---|
| India state outlines (districts dissolved to states, simplified) | `public/analytics/india.json` | `udit-001/india-maps-data` on GitHub (`geojson/india.geojson`), derived from public district boundaries | Check the upstream repository's licence before redistributing outside this demo |
| Landing backdrop and lighting (`zwartkops_straight_sunset`) | `public/landing/sky.webp`, `light.hdr` | Poly Haven | CC0 |
| Landing surface scans (`leafy_grass`, `asphalt_track`, `gravel`, `concrete_wall_008`) | `public/landing/*.webp` | Poly Haven | CC0 |
| Demo dataset (40k policies, 9.5k claims, Indian names, plates, cities) | `data/` (git-ignored), aggregates in `public/analytics/risk.json` | `scripts/generate-data.mjs`, synthetic | Own work |
| Analytics people (16) | `public/analytics/people/` | Microsoft Rocketbox avatar library, hair greyed on the oldest, textures shrunk | MIT |
| Analytics vehicles (9, table below) | `public/analytics/vehicles/` | Sketchfab models via the Objaverse dataset, simplified and cut into parts | CC-BY 4.0 |
| Engines, scooter mirrors, tank and exhaust | inside the vehicle files | `scripts/vehicle-parts.mjs` | Own work |
| Map relief and grains | `src/analytics/scene/land.ts` | Generated in the browser from the state outlines | Own work |
| F1 car used on the landing page | `public/models/rb22.glb` | Tyler_Dave | CC-BY |

## Vehicle models (CC-BY 4.0, credited on the page under States, Credits)

| File | Model | Author |
|---|---|---|
| mini | Tata Nano | BumpkinCZ |
| hatchback | Honda Civic Type R -98 | tiedtke |
| sedan | Volvo S90 Recharge | lazercar |
| suv | Mercedes G-class W263 | Lexyc16 |
| jeep | Jeep Wrangler (free) | Dfuxxc |
| mpv | Suzuki Carry Minivan | ProPolyModels |
| limo | Mercedes S-class | sipanbareyan |
| scooter | VESPA | sa3d |
| motorcycle | Honda CB 750 F Super Sport 1970 | Alex.Ka. |

The SUV, van and limousine had no interior, so they carry a fitted copy of the Volvo's cabin.
