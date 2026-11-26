# Performance Budgets

The world is designed to degrade detail before it degrades interaction. Camera movement, networking, collision and pet identity remain active while distant visuals and expensive rendering work are bounded.

## Runtime Budgets

| Area | Budget |
|---|---|
| Base device pixel ratio | 1.0, capped at 1.5 |
| Antialiasing | Enabled only at a device pixel ratio of 1.25 or below, and disabled in automation |
| Adaptive render scale | 0.58 to 1.0 |
| Sun shadow map | 1024 px, reduced to 512 px on the lowest tier |
| Shadow filtering | PCF with cached static shadow refreshes at about 3 Hz |
| Character shadows | Soft blob shadows; per-mesh character shadow passes disabled |
| Full player detail | Nearest 6 sessions within 24 m |
| Full pet detail | Nearest 10 pets within 30 m |
| Actor render radius | 34 m after the detail budget is applied |
| Foliage cards | About 17,500 tinted instances, below the 22,000 regression ceiling |
| Transparent environment meshes | Below 45; currently 29 |
| Client peer cap | 20 nearest sessions |
| Server session visibility | 20 nearest sessions inside the 42 m interest radius |
| Presence cadence | 300 ms visible, 1000 ms hidden |

The procedural fallback remains active when an animated player is outside the full-detail budget. Home pet identity, movement profiles, collision, chat, map data and remote actions are not removed by visual LOD.

## Rendering Changes

- Removed `preserveDrawingBuffer`; screenshots render and read back in the same frame.
- Replaced transparent flat ground overlays with opaque pre-blended materials.
- Changed the decorative POI rings and butterfly wings to opaque materials.
- Replaced transparent physical water with animated opaque PBR water plus foam and ripples.
- Moved sky gradient and sun-glow calculation from the fragment stage to the sky sphere vertices.
- Reduced leaf-card overdraw and disabled alpha-to-coverage and foliage shadow casting.
- Disabled per-mesh shadows on characters and pets, relying on their existing soft blob shadows.
- Cached static shadow maps instead of rebuilding them every frame.

## Multiplayer Load Shedding

Presence is replaceable state, so overload sheds visual peers instead of disconnecting the user:

1. The server sorts sessions inside the interest radius by distance and selects the nearest 20.
2. Admission evicts the farthest observed session if a closer one arrives.
3. The browser independently caps its peer map at 20.
4. The world renders only the nearest detailed actors while retaining their map/presence state.
5. Socket backpressure still drops replaceable presence packets and closes only genuinely slow non-droppable clients.

## Current Evidence

The headless SwiftShader regression on 2026-11-26 moved from roughly 5-6 FPS before the optimization pass to about 44 FPS after adaptive scaling settled at 0.59, with the 512 px low-tier shadow map and a bounded set of detailed actors. This is software-rendering evidence, not a substitute for real-device p50/p95, thermal and memory testing.

Run:

```bash
npm run smoke:performance
npm run smoke:resolution
npm run smoke:load
```
