# Winter Hot Spring

Winter Hot Spring is the 26th playable Sunny Meadow zone. It promotes the winter Pittura prototype into the shared Three.js world without a second renderer, iframe, CDN import or duplicated pet simulation.

![Winter Hot Spring](screenshots/winter-hot-spring-v1.jpg)

## Runtime Contract

| Property | Value |
|---|---|
| Zone ID | `winter-hot-spring` |
| World center | `x=-66, z=-64` |
| POI ID | `winter-hot-spring` |
| POI travel point | `x=-59.5, z=-61.5` |
| Map position | `15, 18` |
| Environment colliders | 376 world-wide after integration |
| Reused gameplay | Pet follow, jumping, seating, multiplayer presence, map travel, discovery and Field Notes |

## Scene Content

- snow-covered courtyard with layered snow-surface and drift geometry;
- timber engawa tea room with warm shoji panels, pitched roof and snow caps;
- stone-ringed hot spring with an opaque PBR water surface and animated ripples;
- four snow lanterns, warm night lighting and a shared weather-aware light path;
- red plum tree, two snow-laden pines and a small bamboo cluster;
- snowman, two benches and a side-set entrance sign;
- 56 animated steam particles and 140 animated snowfall particles;
- zone-specific pale wind leaves during local exploration.

## Verification

```bash
npm run check:data
npm run lint
npm run build
npm run smoke:winter
npm run smoke:mobile
```

`smoke:winter` verifies:

- map destination and Demo travel;
- local zone becomes `winter-hot-spring`;
- 27 POI rings and at least 360 colliders;
- one hot spring, four lanterns and three snow drifts;
- 56 steam particles and 140 snow particles;
- at least 58 interactive seats, water detail and WebSocket transport.

## Runtime Budget

The full 27-zone scene remains inside the existing environment gates:

- 58.58 FPS and 17.07 ms average frame time in the final production-preview run;
- 18.0 ms p95 and 18.3 ms p99;
- 295 environment meshes, 45 transparent meshes and 213 shadow casters;
- 1,090,171 environment triangles and 132 environment materials.
