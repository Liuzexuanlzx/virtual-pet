# Jacaranda Station

Jacaranda Station is the 23rd playable Sunny Meadow zone. It is a local Three.js implementation of the summer tram-stop prototype, not an iframe and not a CDN dependency.

## Runtime Contract

| Property | Value |
|---|---|
| Zone ID | `jacaranda-station` |
| World center | `x=64, z=36` |
| POI ID | `jacaranda-station` |
| POI travel point | `x=57.5, z=31.5` |
| Map position | `88, 74` |
| Environment colliders | Station contributes tram, tree, bench, canopy and platform bounds |
| Reused gameplay | Pet follow, jumping, multiplayer presence, map travel, discovery and field notes |

## Scene Content

- elevated stone platform with edge trims;
- purple tram body, rounded roof, windows, doors and rails;
- canopy posts and broad roof;
- three platform benches, including a lit bench;
- shared-material Jacaranda trees with purple faceted canopies;
- flower pots, station sign, lamps and a local POI ring;
- path connection from Market Lane.

## Verification

```bash
npm run check:data
npm run build
npm run smoke:station
npm run smoke:mobile
```

`smoke:station` verifies:

- map destination and Demo travel;
- local zone becomes `jacaranda-station`;
- 26 POI rings and at least 265 colliders;
- two isolated browser clients connect through WebSocket and see each other;
- the station is rendered in the shared world.

## Performance Notes

Station geometry uses shared materials and the existing static batching pipeline. Runtime counts after integration:

- environment meshes: 293;
- transparent meshes: 38;
- shadow casters: 198;
- environment triangles: 1,013,207;
- environment materials: 118.

All structural budgets remain below the existing mesh, transparency, triangle and material ceilings. On the same Apple M5 host, the current `main` baseline measured 33.4 ms p95, while repeated integrated-station samples measured 31.1–32.8 ms. This is not a station regression, although the machine's absolute p95 remains above the historical 30 ms target and should be rechecked on a controlled test host.
