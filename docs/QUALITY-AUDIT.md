# World Quality And Clipping Audit

This file is the human-readable record for visual quality, grounding and clipping regressions in the World scene. Every asset-detail or collision change must update the latest run and add a history row. Raw machine-readable snapshots live in `docs/quality-audits/`.

## Current Gate

Run from the repository root with the World development server active:

```bash
WORLD_URL=http://127.0.0.1:3000/world node scripts/world-smoke.mjs
WORLD_URL=http://127.0.0.1:3000/world npm run smoke:camera
WORLD_URL=http://127.0.0.1:3000/world npm run smoke:performance
```

The gate fails on any static, dynamic, waypoint or world-bound penetration. It also fails if an actor spawns or finishes movement inside a collider, a player/pet foot reference drifts by more than `0.25 m`, a building foundation gap exceeds `0.12 m`, required architecture detail disappears, a remote actor clips into the first-person camera, or the render budget is exceeded.

## Latest Passed Run

| Field | Latest value |
|---|---:|
| Date | 2026-12-11 |
| Static colliders | 756 |
| Audited collision agents after multiplayer movement | 36 |
| Static / dynamic / waypoint / bounds penetrations | 0 / 0 / 0 / 0 |
| Collider probe penetrations | 0 |
| Grounded landmark foundations | 7 / 7 |
| Largest foundation gap | ~0.000000001 m |
| Player foot height | 0.2154 m |
| Pet foot height | 0.0350 m |
| Player/pet foot-reference drift | 0.00169 m |
| First-person near-camera occluders | 0 |
| Roof tiles / pavilion tile bands | 412 / 72 |
| Footing blocks / window planters | 174 / 6 |
| Framed signs | 21 |
| Camera third/first switch | 15.8 / 16.9 ms |
| Camera 360-degree p95 | 28.5 ms |
| Stable FPS / p95 | 59.69 FPS / 28.3 ms |
| Environment meshes | 474 / 640 |
| Shadow casters | 246 / 350 |
| Environment triangles | 1,370,641 / 1,450,000 |
| Environment materials | 200 / 210 |

## Remaining Risks

- Foot IK and toe locking are not authored for every slope, stair and seated pose. Runtime grounding currently passes the measured flat/platform cases, not full deformable-surface contact.
- Clothing, hair and pet accessories do not have complete soft-body or per-garment collision. Extreme animation poses still need authored pose-space correction.
- Static collision and actor-to-world clipping are gated. Small prop-to-prop intersections are not yet a full rigid-body simulation.
- The next low-detail visual targets are first-person hand silhouettes, high-contrast grass clumps, some market-stall assemblies and cloud silhouettes.

## History

| Date | Change | Result | Evidence |
|---|---|---|---|
| 2026-12-11 | Replaced placard signs, detailed pavilion roofs, rebuilt the distant mountain ring, added Market Lane stalls and completed the Little Stage | Passed | `docs/quality-audits/2026-12-11.json` |
| 2026-12-10 | Added roof/footing/facade detail and removed successfully replaced fallback subtrees | Passed | Commit `5733850`, `docs/PERFORMANCE.md` |
