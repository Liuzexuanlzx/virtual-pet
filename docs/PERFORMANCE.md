# Performance Budgets

The world is designed to degrade detail before it degrades interaction. Camera movement, networking, collision and pet identity remain active while distant visuals and expensive rendering work are bounded.

## Runtime Budgets

Player-selectable quality modes:

| Mode | DPR ceiling | Adaptive range | Shadows | Post-processing |
|---|---:|---|---:|---|
| Auto | 1.5 | 0.58-1.0 | 512/1024 adaptive | Bloom and sharpen when quality allows |
| Detail | 1.5 | 0.72-1.0 | 1024 | Bloom and sharpen |
| Performance | 1.0 | 0.50-0.82 | 512 | Disabled |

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
| Foliage cards | About 19,200 tinted instances, below the 22,000 regression ceiling |
| Transparent environment meshes | Up to 50 in the 30-zone scene; currently 38 |
| Environment meshes / shadow casters | Up to 640 / 350; currently 474 / 246 |
| Environment triangles | Up to 1.45M; currently about 1.37M after authored assets, near-detail architecture, market/stage fixtures and sculpted horizon meshes were added |
| Environment materials | Up to 210; currently 200 |
| Production dist payload | Up to 45 MiB; currently about 43.0 MiB |
| Public model payload | Up to 28 MiB; currently about 27.5 MiB |
| Static environment materials | Lambert with albedo, normal, bump, alpha, emissive and fog retained |
| Hero materials | Characters, external CC0 props and other focal assets remain PBR |
| Solid-color batches | Vertex-colored Lambert/Basic geometry merged into shared draw calls |
| Baked contact AO | 1024 px world-space overlay generated once from collision footprints |
| Client peer cap | 20 nearest sessions |
| Server session visibility | 20 nearest sessions inside the 42 m interest radius |
| Presence cadence | 300 ms visible, 1000 ms hidden |

The procedural fallback remains active when an animated player is outside the full-detail budget. Home pet identity, movement profiles, collision, chat, map data and remote actions are not removed by visual LOD.

## Rendering Changes

- Removed `preserveDrawingBuffer`; screenshots render and read back in the same frame.
- Replaced transparent flat ground overlays with opaque pre-blended materials.
- Changed the decorative POI rings and butterfly wings to opaque materials.
- Replaced transparent physical water with animated opaque PBR water plus foam and ripples.
- Added a shared Fresnel water material hook with two independently scrolling texture layers, soft wave highlights, animated foam and brighter impact ripples across all major water bodies.
- Converted grass, tree foliage and lamp glass from unnecessary transparent sorting to alpha-tested opaque materials where possible, reducing transparent environment meshes from 86 to 38.
- Moved sky gradient and sun-glow calculation from the fragment stage to the sky sphere vertices.
- Reduced leaf-card overdraw and disabled alpha-to-coverage and foliage shadow casting.
- Disabled per-mesh shadows on characters and pets, relying on their existing soft blob shadows.
- Cached static shadow maps instead of rebuilding them every frame.
- Converted broad static environment materials from PBR to Lambert while preserving color maps, normal maps, bump maps, alpha, emissive and fog.
- Packed solid-color static props into shared vertex-colored geometry batches; environment materials fell to 74 for the measured scene.
- Kept PBR on character/pet assets and licensed external hero props, where specular response and close-up material quality matter most.
- Added a 1024 px baked ground-contact AO and canopy-shadow layer generated from collision geometry, improving grounding for one additional transparent draw.
- Added a near-detail architecture pass for the five authored zones: procedural facade color/bump maps, roof shingles and ridges, layered stone footings, timber braces, window planters and platform edge stones.
- Removed procedural fallback subtrees from the scene graph after an external CC0 replacement is resident. Failed loads still retain the original fallback, while successful loads avoid invisible mesh and traversal overhead.

## Scene Warmup And Camera Transitions

- All five interactive zone chunks stay visible instead of being toggled by distance while the player walks.
- Startup prewarms every scene texture, compiles all material programs, performs one hidden cube-view geometry upload and renders both camera modes across all four cardinal directions into a 64 px offscreen target.
- External CC0 props repeat the warmup after their asynchronous insertion, before the world reports the asset load as complete.
- `smoke:camera` switches both view modes and performs a full 360-degree turn; the separate switch-frame budget prevents a regression to first-use shader compilation stutter.

## Multiplayer Load Shedding

Presence is replaceable state, so overload sheds visual peers instead of disconnecting the user:

1. The server sorts sessions inside the interest radius by distance and selects the nearest 20.
2. Admission evicts the farthest observed session if a closer one arrives.
3. The browser independently caps its peer map at 20.
4. The world renders only the nearest detailed actors while retaining their map/presence state.
5. Socket backpressure still drops replaceable presence packets and closes only genuinely slow non-droppable clients.

## Current Evidence

The headless SwiftShader regression on 2026-11-26 moved from roughly 5-6 FPS before the optimization pass to about 60 FPS after material tiering and adaptive scaling settled at 0.92. This is software-rendering evidence, not a substitute for real-device p50/p95, thermal and memory testing.

A headed Chrome run on the Apple M5 / 24 GB / 4K test machine used the ANGLE Metal renderer at a 1920x1080 CSS viewport and 2x device pixel ratio. Full PBR on the procedural environment measured about 20 FPS. Retaining texture/normal detail with graded Lambert materials, open-source hero assets and vertex-color batching sustains roughly 44-55 FPS in repeated adaptive runs. After expanding to 30 zones and adding the three curated vegetation assets, the world smoke profile holds around 17-21 ms after warm-up. The result is hardware-backed evidence, but still not a substitute for a long thermal and memory soak.

### Texture Codec Regression

The all-WebP external texture pass reduced download size but regressed the frame-tail path on the same Metal test machine. Five steady-state A/B runs of the unchanged scene measured p95 frame times of 17.6, 19.6, 24.6, 32.4 and 37.0 ms (median 24.6 ms). Per-asset substitution isolated `Island Tree 02`: restoring only its nine textures to JPEG returned four A/B runs to 18.8-21.4 ms while the other five props remained WebP.

The shipped catalog therefore keeps JPEG on `Island Tree 02` and WebP on the other color/ORM textures. Five fresh production-preview runs after that change measured 56.62-60.23 FPS and p95 frame times of 17.6-21.9 ms on the 1280x800 DPR1 automation viewport. `smoke:performance` now fails a hardware renderer when p95 exceeds 30 ms. Software renderers retain the existing 20 FPS floor because their frame-tail distribution is not comparable with the hardware budget.

The final production-preview baseline for Sakura Waterside Room measured 58.58 FPS, 18.0 ms p95 and 18.3 ms p99 with 295 environment meshes, 45 transparent meshes, 213 shadow casters, 1,090,171 triangles and 132 materials. After the architecture-detail, framed-sign, sculpted-horizon, vegetation-colour, market-stall and stage-fixture pass, the current 30-zone profile measured 59.69 FPS, 16.75 ms mean frame time, 28.3 ms p95 and 29.6 ms p99 with 474 meshes, 38 transparent meshes, 246 shadow casters, 1,370,641 triangles and 200 materials. The p95 gate uses the app render loop directly over a 12-second sample instead of a competing test-side animation loop.

## Long-Run Soak

`npm run soak` defaults to a 30-minute browser session and samples app FPS, frame time, JS heap, transport state and forced offline/online reconnects. It writes a JSON report under `outputs/soak/` and fails on browser errors, unrecovered transport, a frame-rate collapse above 60% or heap growth above 160 MB.

```bash
WORLD_URL=http://127.0.0.1:3000/world npm run soak
# short harness check
WORLD_URL=http://127.0.0.1:3000/world SOAK_MINUTES=0.25 SOAK_SAMPLE_SECONDS=5 npm run soak
```

Arm the release gate only after three full 30-minute reports are retained. The short mode proves the harness, not thermal or memory stability.

Run:

```bash
WORLD_URL=http://localhost:3024/world npm run smoke:performance
npm run smoke:resolution
npm run smoke:load
```

Use a production preview for the release performance gate:

```bash
npm run build
npm run preview -- --port 3024 --strictPort
```

The dev server remains suitable for functional smoke tests, but its React/Vite instrumentation is not the production frame-time baseline.
