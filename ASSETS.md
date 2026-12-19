# Assets and credits

Everything is generated in code unless listed here.

| Asset | Where | Source | Licence |
|---|---|---|---|
| India state outlines (districts dissolved to states, simplified) | `public/analytics/india.json` | `udit-001/india-maps-data` on GitHub (`geojson/india.geojson`), derived from public district boundaries | Check the upstream repository's licence before redistributing outside this demo |
| Studio HDRI (reflections and ambient light) | `public/hdri/studio_small_09_2k.hdr` | Poly Haven | CC0 |
| Landing backdrop and lighting (`zwartkops_straight_sunset`) | `public/landing/sky.webp`, `light.hdr` | Poly Haven | CC0 |
| Landing surface scans (`leafy_grass`, `asphalt_track`, `gravel`, `concrete_wall_008`) | `public/landing/*.webp` | Poly Haven | CC0 |
| Demo dataset (40k policies, 9.5k claims, Indian names, plates, cities) | `data/` (git-ignored), aggregates in `public/analytics/agg.json` | `scripts/generate-data.mjs`, synthetic | Own work |
| People, cars, motorcycles, weather, map | `src/analytics/scene/` | Procedural (primitives), no downloaded models | Own work |
| F1 car used on the landing page | `public/models/rb22.glb` | Tyler_Dave | CC-BY |

People and vehicles are stylised procedural models. Photoreal rigged humans and detailed car models would need licensed assets (Mixamo, Sketchfab and similar sites require a sign-in), so none were downloaded.
