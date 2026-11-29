# Autumn Maple Island

Autumn Maple Island is the 25th playable Sunny Meadow zone. It promotes the third Pittura prototype into the shared Three.js world while preserving one renderer, one pet simulation, shared collision and map travel.

![Autumn Maple Island](screenshots/autumn-maple-island-v1.jpg)

## Runtime Contract

| Property | Value |
|---|---|
| Zone ID | `autumn-maple-island` |
| World center | `x=-66, z=-24` |
| POI ID | `autumn-maple-island` |
| POI travel point | `x=-60.7, z=-24.2` |
| Map position | `15, 37` |
| Environment colliders | 353 world-wide after integration |
| Reused gameplay | Pet follow, jumping, seating, multiplayer presence, map travel, discovery and Field Notes |

## Scene Content

- circular mirror lake with a low-roughness PBR surface and merged animated ripples;
- raised stone island, rock shoreline and a timber bridge with lantern posts;
- two-tier hexagonal grand pavilion with red columns, marble rails and a dark upturned roof;
- single-tier waterside pavilion, stone tables and warm palace lanterns;
- six dense crimson and orange maple trees with 240 instanced ground leaves;
- two curved walkways, two interactive benches, two path lamps and a shoreline sign;
- 29 overlapping ring-shore water colliders that block the lake while leaving the bridge corridor open;
- zone-specific red and orange wind-gust leaves.

## Verification

```bash
npm run check:data
npm run lint
npm run build
npm run smoke:autumn
npm run smoke:mobile
```

`smoke:autumn` verifies:

- map destination and Demo travel;
- local zone becomes `autumn-maple-island`;
- 27 POI rings and at least 300 colliders;
- two pavilions, three total pavilion tiers and at least five maple trees;
- at least 220 ground leaves, six lanterns and 28 ring-shore water colliders;
- at least 56 interactive seats, water ripples and WebSocket transport.

## Runtime Budget

The full 27-zone scene remains inside the existing environment gates:

- 58.58 FPS and 17.07 ms average frame time in the final production-preview run;
- 18.0 ms p95 and 18.3 ms p99;
- 295 environment meshes, 45 transparent meshes and 213 shadow casters;
- 1,090,171 environment triangles and 132 environment materials.
