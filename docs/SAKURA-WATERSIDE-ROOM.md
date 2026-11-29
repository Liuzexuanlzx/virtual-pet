# Sakura Waterside Room

Sakura Waterside Room is the 27th playable Sunny Meadow zone and the final seasonal Pittura promotion. It uses the shared Three.js renderer, pet simulation, collision system and map travel rather than an iframe or standalone runtime.

![Sakura Waterside Room](screenshots/sakura-waterside-room-v1.jpg)

## Runtime Contract

| Property | Value |
|---|---|
| Zone ID | `sakura-waterside-room` |
| World center | `x=64, z=-28` |
| POI ID | `sakura-waterside-room` |
| POI travel point | `x=64, z=-22.6` |
| Map position | `88, 35` |
| Environment colliders | 408 world-wide after integration |
| Reused gameplay | Pet follow, jumping, seating, multiplayer presence, map travel, discovery and Field Notes |

## Scene Content

- warm timber waterside tea room with a lattice facade, round window and gabled tiled roof;
- low wooden bridge over an opaque animated stream;
- four sculpted sakura trees with 320 instanced blossoms;
- 160 ground petals and 80 continuously falling petal particles;
- two interactive benches, two stone lanterns and a side-set entrance sign;
- shared water collision blocks the stream while preserving the bridge corridor;
- zone-specific pale-pink wind leaves during local exploration.

## Verification

```bash
npm run check:data
npm run lint
npm run build
npm run smoke:sakura
npm run smoke:mobile
```

`smoke:sakura` verifies:

- map destination and Demo travel;
- local zone becomes `sakura-waterside-room`;
- 27 POI rings and at least 390 colliders;
- one waterside room, four sakura trees and two stone lanterns;
- at least 300 blossom instances, 80 falling petals and 13 stream colliders;
- at least 60 interactive seats, water detail and WebSocket transport.

## Runtime Budget

The final production-preview acceptance run measured:

- 58.58 FPS and 17.07 ms average frame time;
- 18.0 ms p95 and 18.3 ms p99 over a 12-second in-engine sample;
- 295 environment meshes, 45 transparent meshes and 213 shadow casters;
- 1,090,171 environment triangles and 132 environment materials.
