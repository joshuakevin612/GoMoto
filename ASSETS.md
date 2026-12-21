# Assets and credits

Everything is generated in code unless listed here.

| Asset | Where | Source | Licence |
|---|---|---|---|
| India state outlines (districts dissolved to states, simplified) | `public/analytics/india.json` | `udit-001/india-maps-data` on GitHub (`geojson/india.geojson`), derived from public district boundaries | Check the upstream repository's licence before redistributing outside this demo |
| Landing backdrop and lighting (`zwartkops_straight_sunset`) | `public/landing/sky.webp`, `light.hdr` | Poly Haven | CC0 |
| Landing surface scans (`leafy_grass`, `asphalt_track`, `gravel`, `concrete_wall_008`) | `public/landing/*.webp` | Poly Haven | CC0 |
| Demo dataset (30k people, 34.5k policies, 4.7k claims across all 34 states and UTs on the map; Indian names, RTO plates, cities, models) | `data/` (git-ignored), aggregates in `public/analytics/risk.json` | `scripts/generate-data.mjs`, synthetic | Own work |
| Analytics people (16, table below) | `public/analytics/people/` | Sketchfab, posed with arms down, idle motion added to the rigged ones, hair greyed on the oldest, recoloured clothes on M5 and M6 | CC-BY 4.0 |
| Analytics vehicles (10, table below) | `public/analytics/vehicles/` | Sketchfab, simplified and cut into claim parts | CC-BY 4.0 |
| Engines; paint on the Royal Enfield and scooter | inside the vehicle files | `scripts/vehicle-parts.mjs`, `scripts/prepare-vehicles.mjs` | Own work |
| Map pits and grains | `src/analytics/scene/land.ts` | Generated in the browser from the state outlines | Own work |
| F1 car used on the landing page | `public/models/rb22.glb` | Tyler_Dave | CC-BY |

## Vehicle models (CC-BY 4.0, credited on the page under States, Credits)

| File | Model | Author |
|---|---|---|
| scooter | OLA Electric Activa | nijjar creative (nijjarcreative) |
| motorcycle | Pulsar 135 Ls 2 | e-restrepo1114 (EmanuelRestrepoVelez) |
| cruiser | royal enfield | rohitart3d |
| entry | 2024 Maruti Suzuki Alto K10 VXI | BHP3D |
| hatchback | 2013 Suzuki WagonR | BHP3D |
| sedan | 2022 Maruti Suzuki Swift Dzire | BHP3D |
| compact | 2022 Maruti Suzuki Vitara Brezza | BHP3D |
| suv | 2022 Mahindra Scorpio-N | BHP3D |
| mpv | 2022 Suzuki Ertiga | BHP3D |
| auto | Autorikshaw - Indian Tuk Tuk | bhagathartworks |

## People models (CC-BY 4.0, credited on the page)

| File | Model | Author |
|---|---|---|
| F0 | Indian Teen In Shorts, Female | Pixel_Monster (ar.jethin) |
| F1 | modern indian woman 2 | Pixel_Monster (ar.jethin) |
| F2 | Modern Indian Woman | Pixel_Monster (ar.jethin) |
| F3 | Indian Office Woman | Pixel_Monster (ar.jethin) |
| F4 | indian woman in traditional saree outfit | abhiaimer |
| F5 | Indian women | Sorojithaldar98 |
| F6 | Indian poor aunty 3d model fts | sunnykhude |
| F7 | Indian aunty red saree women 3 model fts a.i | sunnykhude |
| M0 | Indian Man In Tshirt | Pixel_Monster (ar.jethin) |
| M1 | indian man in pattern shirt | Pixel_Monster (ar.jethin) |
| M2 | Indian Man In Casuals | Pixel_Monster (ar.jethin) |
| M3 | Indian Overweight Man Striped Shirt | Pixel_Monster (ar.jethin) |
| M4 | Indian Village Old Man Famous | saksham12x |
| M5 | Old Man 2 | pankhkhan |
| M6 | Old Man 1 | pankhkhan |
| M7 | Indian Old man | Yash. |

Sources are unpacked into `model-src/analytics/sf/<file>/` (git-ignored, each with its `license.txt`) and built with `node scripts/prepare-people.mjs` and `node scripts/prepare-vehicles.mjs`.
