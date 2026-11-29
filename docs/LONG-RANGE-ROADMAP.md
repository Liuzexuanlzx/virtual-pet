# Long-Range Roadmap

Assessment date: 2026-11-26

## North Star

Keep the product's runtime class stable while raising its visual ceiling.

The target is not "the most advanced renderer". The target is a playable stylised virtual-pet world that:

- reaches 45–60 FPS at 1080p on a modern integrated GPU or Apple Silicon;
- reaches at least 30 FPS at a reduced mobile resolution;
- stays below 1.2M visible triangles, 320 environment meshes, 45 transparent meshes and 140 environment materials;
- loads the first useful frame without a long shader, texture or neural-model warmup;
- keeps a procedural fallback when an authored asset fails;
- has deterministic collision, save and multiplayer behavior.

The production pipeline may spend minutes or hours offline. The user's browser may not spend seconds doing that work every session.

## Current Baseline

Current evidence from the live checks:

| Metric | Current value |
|---|---:|
| Zones | 27 |
| Trees | 93 |
| Seats | 60 |
| External CC0 assets | 6 |
| Environment meshes | 295 |
| Transparent meshes | 45 |
| Shadow casters | 213 |
| Environment triangles | 1,090,171 |
| Standalone FPS | 58.58 |
| Frame time | 17.07 ms |
| Frame p95 / p99 | 18.0 / 18.3 ms |
| Hero-tree far LOD | 57,151 → 2 triangles |
| World normal-mapped materials | 31 / 91 |
| Cloud variants | 8 groups / 64 puffs / 8 variants |
| First-person hand groups | 8 finger groups / 20 meshes |
| Environment probe | 64px / 4 weather bakes |
| Home pad leakage | 0 |

This is already a strong course-project vertical slice. The next work should reduce visible repetition and improve hero content without turning the browser client into a neural-rendering runtime.

## Runtime Admission Gate

Every new rendering or content method must pass this gate before it becomes part of the default build.

1. Measure baseline frame time, GPU/CPU time proxy, memory, load time and draw calls.
2. Provide a disabled-by-default feature flag.
3. Provide a low-quality fallback.
4. Run 1080p desktop and reduced-resolution mobile acceptance.
5. Verify the world still loads with the feature asset missing.
6. Compare visual screenshots at fixed camera positions.
7. Only then make it default.

No method is accepted because a paper reports high FPS on a different renderer or GPU.

## 2026 Research Revision

A broader 2025–2026 sweep changed one scheduling decision:

- HLOD/impostors, KTX2 textures and authored hero assets remain the highest-return work.
- 3DGS should get a time-boxed background-only lab, not a default-renderer rewrite.
- WebGPU is an optional high-quality path, not a baseline requirement.
- Neural garment, neural skinning and neural GI papers are research references only.

The detailed evidence and open-source candidates are in [RENDERING-METHODS-2026-11-26.md](RENDERING-METHODS-2026-11-26.md).

### 3DGS lab go/no-go gate

Run for two weeks at most:

1. Build one static background scene from a fixed viewpoint.
2. Load it through Gaussian-Splat-Lite behind a feature flag.
3. Do not attach collision, pets, chairs or player animation to it.
4. Measure first load, memory, frame time and mobile fallback.
5. Ship only if it beats the current background on visual value without breaking the current device class.
6. Otherwise archive the experiment and keep the mesh world.

## Paper-to-Runtime Policy

### Adopt as offline compilation or baked data

These methods increase build time, storage and QA work, but have low recurring runtime cost:

- **Impostor LOD** for distant trees and vistas: bake high-detail silhouettes offline, render a cheap billboard/cross-card at distance.
- **HLOD**: merge distant procedural props into a few batches and render lower-detail versions.
- **Reflection probes / radiance caching**: bake a small cube map at major POIs, refresh only on major lighting changes.
- **Lightmaps, AO maps and detail normals**: spend GPU time offline in Blender or the asset compiler, not every frame.
- **Neural material distillation**: use a learned model offline to generate or compress PBR maps, then ship conventional textures.
- **Decimated authored scans**: use source assets only as bake/source material; ship Meshopt-compressed LODs.

### Adopt only as optional high-quality experiments

- **Planar water reflection**: useful, but is an extra render pass; keep it behind Detail mode only.
- **Limited Gaussian splat background**: possible for a fixed skyline or distant garden, but needs sorting, compression, collision exclusion and a fallback.
- **Temporal upscaling**: possible if it can run without a learned model; current dynamic resolution + sharpen remains the baseline.

### Do not adopt in the default browser runtime yet

- **Full 3D Gaussian Splatting world**: memory, sorting, fill rate, editability, collision and WebGL support make it unsuitable for the interactive gameplay layer.
- **NeRF scene rendering**: incompatible with deterministic collision, editing and low-end WebGL.
- **ReSTIR/GI ray tracing**: requires hardware and renderer features outside the current WebGL baseline.
- **Neural super-resolution per frame**: adds model loading, inference latency, memory and device fragmentation.
- **Neural texture decompression per pixel**: current browser/WebGL pipeline is not a suitable deployment target.
- **Full water transmission/refraction**: measured at roughly 43 FPS in this scene; not worth the visual gain.

## Delivery Phases

The estimates below assume a small team of 3–5 people. A single part-time developer should multiply them substantially.

### Phase 0 — Baseline and budget lock (1 week)

Deliverables:

- One golden-path demo with a fixed camera route.
- Automated p50/p95 frame-time, draw-call, triangle, load-time and payload-size capture.
- Asset inventory with source, license, LOD count, texture dimensions and fallback.
- A written decision on minimum desktop and mobile device classes.
- Freeze new zone count until the budget is stable.

Exit criteria:

- The same build can be measured on macOS and Windows.
- A regression automatically identifies which scene asset or material changed.
- No new visual asset enters without a runtime budget row.

### Phase 1 — Runtime-cost wins (2–3 weeks)

Deliverables:

- Tree/vista impostor LOD and distance bands.
- HLOD batches for distant scenery.
- Per-POI static reflection probes.
- Texture compression path, preferably KTX2/Basis with a clear fallback.
- Material atlas and draw-call report.
- Optional BVH acceleration for expensive camera/prop queries where profiling proves a win.
- Automatic quality drop for unsupported devices.

Why first:

This phase increases production work but reduces or preserves the user's runtime cost. It directly addresses the user's constraint that device requirements must not explode.

Exit criteria:

- No increase above 320 environment meshes.
- No increase above 45 transparent meshes.
- Visible triangles remain below 1.2M.
- 1080p desktop stays at or above the baseline frame budget.
- A missing probe or impostor falls back to the current procedural scene.

### Phase 2 — Hero-art replacement (3–5 weeks)

Deliverables:

- 3–5 authored hero trees, not 94 copies of one scan.
- 1 authored hero pet with facial controls, fur cards and three LODs.
- 1 authored player hand/forearm set.
- Near-field fern, shrub and flower variants from CC0 sources.
- One authored fountain/water focal area with reflection probe support.
- Offline AO and detail maps for the hero assets.

Exit criteria:

- A fixed close-up contact sheet shows a clear quality jump over the current procedural assets.
- Hero assets have LOD0/LOD1/LOD2 and collision proxies.
- Low-end mode substitutes lower LODs without changing gameplay.
- Every asset has provenance, budget and a fallback.

### Phase 3 — Depth over breadth (3–4 weeks)

Do not add another zone by default. Make one existing zone clearly better:

- One authored social hub with routines and micro-events.
- One authored quest or daily objective chain.
- Better seated and furniture interactions.
- More natural pet micro-actions and audio.
- A local soundscape with surface-specific footsteps and pet cues.

Exit criteria:

- A new player can complete a meaningful 5–10 minute loop without a developer guide.
- The world has one memorable place, not only a larger map.
- The interaction produces state changes, memories and audio feedback.

### Phase 3.5 — Background 3DGS lab (2 weeks, optional)

This phase is intentionally time-boxed and does not block the core roadmap.

- One fixed distant vista.
- One splat renderer behind a flag.
- One LOD/compression format.
- WebGL mesh world remains the default and fallback.
- No collision, gameplay or character integration.

Exit criteria:

- First load and memory stay within the documented staging budget.
- Visual comparison is made at a fixed camera.
- The experiment is archived if it cannot run on the target mid-range device.

### Phase 4 — Production hardening (4–6 weeks)

This phase turns the course vertical slice into an invite-only staging service:

- Managed Postgres or verified persistent volume.
- Cloud-save backup and restore drill.
- Moderation queue, report evidence, mute/kick/ban controls.
- Error monitoring, uptime checks, release status and rollback.
- Real-browser and real-device performance matrix.
- Privacy, retention, deletion and support copy.

Exit criteria:

- 30–50 invited users can complete login, play, save, return and delete account.
- Restore from backup succeeds.
- A failed release can be rolled back without losing cloud saves.
- A real low-end device remains playable at a documented reduced quality tier.

## Phase 5 — Public beta (6–10 weeks)

Only after the first four phases:

- Small controlled cohort.
- Analytics for load failure, frame p95, session length, return rate and save errors.
- Community and moderation staffing.
- Content cadence with one hero asset or one authored interaction per release.
- No promise of 4K realtime on every device.

## Paper Cost / Benefit Matrix

| Method | Production cost | Runtime cost | Visual upside | Decision |
|---|---|---|---|---|
| Impostor LOD | Medium | Low | Medium–high | Priority |
| HLOD | Medium | Low | Medium | Priority |
| Static reflection probes | Low–medium | Very low | Medium | Adopt progressively |
| KTX2/Basis textures | Medium | Lower memory/bandwidth | Neutral | Priority |
| Authored PBR + LOD | High | Medium | High | Hero assets only |
| Planar water reflection | Medium | Medium | Medium | Detail tier only |
| Gaussian-splat background | High | Unclear, potentially high | High | Experiment only |
| Neural super-resolution | High | High | Medium | Reject for now |
| ReSTIR/GI | Very high | High and hardware-dependent | High | Reject for WebGL baseline |
| Neural materials | Very high | High | High | Distill offline into PBR |
| Full 4K textures everywhere | High | Very high | Low marginal | Reject |

## Asset Migration Rules

Continue migrating assets selectively:

- prefer CC0 assets with embedded 1K/2K textures and published provenance;
- decimate high-poly scans offline before runtime;
- require a fallback and collision policy;
- reject source assets above the runtime triangle budget unless a stable LOD pipeline exists;
- do not add a large tree scan merely because it looks good in a still image.

Current examples:

- `island_tree_02`: good hero tree after simplification.
- `fern_02`: good near-ground vegetation because it is small, 1K and 6.2k triangles.
- `tree_small_02`: rejected for now because the source is about 4.65M triangles.
- `pine_tree_01`: rejected for now because the source is about 17.4M triangles.

## Maintenance Consequences

If we add more offline-only methods:

- Build time increases.
- Asset storage and CI artifact size increase.
- We need a bake cache, versioned generated outputs and deterministic validation.
- The user-facing GPU requirement should stay approximately the same.
- This is the preferred trade-off.

If we add runtime neural or Gaussian methods:

- Shader/model warmup and device-driver variance appear.
- Memory and battery use increase.
- Quality becomes difficult to guarantee on low-end phones.
- Debugging moves from scene geometry to opaque model/runtime behavior.
- The product's minimum device class rises.
- This is not acceptable unless the feature is optional and has a conventional fallback.

## Immediate Next Ten Actions

1. Capture a baseline contact sheet and p95 frame-time report.
2. Add the runtime admission gate to CI.
3. Extend the hero-tree impostor pipeline to procedural tree/vista clusters behind a feature tier.
4. Add KTX2/Basis texture conversion experiment.
5. Add per-POI environment probes.
6. Replace the nearest 3–5 procedural trees with authored variants.
7. Add a hero pet LOD0/LOD1/LOD2 pipeline.
8. Add surface-specific sampled audio assets.
9. Run the two-week background-only 3DGS lab behind a flag.
10. Build one authored 5–10 minute gameplay loop.
11. Run the 30–50 user invite-only staging test.

## Release Philosophy

The correct progression is:

```text
course demo
  -> stable vertical slice
  -> invite-only staging
  -> measured public beta
  -> commercial product only after moderation, operations and art production are funded
```

Do not move to the next stage because a feature list is longer. Move when the current stage has evidence.
