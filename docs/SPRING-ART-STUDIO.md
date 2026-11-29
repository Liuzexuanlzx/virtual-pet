# Spring Art Studio

Spring Art Studio is the 24th playable Sunny Meadow zone. It promotes the first Spring Pittura prototype into the shared Three.js world without an iframe, CDN import, duplicated pet simulation, or separate renderer.

![Spring Art Studio](screenshots/spring-art-studio-v1.jpg)

## Runtime Contract

| Property | Value |
|---|---|
| Zone ID | `spring-art-studio` |
| World center | `x=-66, z=32` |
| POI ID | `spring-art-studio` |
| POI travel point | `x=-58.2, z=31.2` |
| Map position | `15, 67` |
| Environment colliders | 282 world-wide after integration |
| Reused gameplay | Pet follow, jumping, seating, multiplayer presence, map travel, discovery and Field Notes |

## Scene Content

- cream cottage with pink trim, glazed door, flower boxes and a pitched roof;
- three-level circular art tower with a ribbed glass rotunda and conservatory dome;
- curved exterior stair, balcony planters, weathervane and brass handrail;
- painting easel with a generated watercolor canvas and paint palette;
- spring pond with water surface, shoreline foam, animated ripples, rocks and lily pads;
- dense cherry-blossom canopy, 156 flower instances and 180 ground-petal instances;
- two interactive benches, two lamps, a side-set studio sign and an approach path;
- zone-specific pink wind-gust petals while the player explores the studio.

## Verification

```bash
npm run check:data
npm run lint
npm run build
npm run smoke:spring
npm run smoke:mobile
```

`smoke:spring` verifies:

- map destination and Demo travel;
- local zone becomes `spring-art-studio`;
- 27 POI rings, at least 270 colliders and WebSocket transport;
- three tower levels, one easel and eight dome ribs;
- 156 flower instances and 180 ground petals;
- seating and animated pond ripples remain available.

## Runtime Budget

The build reuses shared world materials and the existing static batching pipeline. Transparent meshes are limited to the glazed door, rotunda, dome, pond surface, shoreline foam and two ripples. The Apple M5 acceptance run measured:

- 58.58 FPS and 17.07 ms average frame time in the final production-preview run;
- 18.0 ms p95 and 18.3 ms p99;
- 295 environment meshes, 45 transparent meshes and 213 shadow casters;
- 1,090,171 environment triangles and 132 environment materials.

All values remain under the 320-mesh, 45-transparent, 220-shadow-caster, 1.15M-triangle and 140-material gates.
