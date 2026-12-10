# Production 3D Asset Pipeline

## Why Blender is needed

The current prototype deliberately uses code-generated geometry and a hierarchical procedural rig. That is enough to validate movement, social interaction and multiplayer co-presence, but it cannot reach market-level character quality.

Market-quality characters require authored assets with:

- skinned meshes and real bone weights;
- facial shape keys or facial bones;
- multiple animation clips and blend transitions;
- PBR textures and garment/material masks;
- LOD meshes and shadow proxies;
- authored collision and attachment sockets;
- animation retargeting across species and body variants.

Blender is the appropriate DCC for the next stage. The pipeline should target glTF 2.0 / `.glb` because Three.js can load it directly.

## Target character package

### Player avatars

Minimum vertical-slice package:

| Item | Target |
|---|---|
| Body types | 3 silhouettes |
| Base rig | 65–85 bones |
| Face | 8–12 expression shape keys |
| Hair | 6 modular styles |
| Tops / bottoms | 6 + 5 modular meshes |
| Accessories | scarf, bag, glasses, hat |
| Locomotion | idle, walk, run, turn, stop |
| Social | wave, pet, sit, cheer, photo pose |
| Voice/speech | mouth open/close and subtle head nods |
| LODs | LOD0, LOD1, LOD2 |
| Materials | no more than 4 per outfit |

### Pet avatars

| Item | Target |
|---|---|
| Species package | at least 4 high-quality species |
| Rig | 30–50 bones |
| Face | eyes, eyelids, jaw and ear controls |
| Secondary motion | tail, ears, scarf, fur tufts |
| Locomotion | idle, walk, run, turn, sit, sleep |
| Social | greet, sniff, paw, play, beg, shy |
| Interaction | pet reaction, pick-up/held, recall |
| LODs | LOD0, LOD1, LOD2 |
| Outfit support | collar, hat, back item sockets |

### World modular kit

- curved stone and dirt path pieces;
- grass, flowers, shrubs, stones and tree clusters;
- benches, lamps, bins, signs, rope fences;
- pergola, stage, bridge, picnic and play equipment;
- facade modules for future pavilion/café shells;
- collision meshes and environment sockets;
- at least three LODs for trees and large props.

### Curated external props

High-exposure props can use vetted CC0 assets when they materially improve surface detail, silhouette, or material response. They do not replace identity characters and do not become a blanket substitute for the modular kit.

- Provider and license: Poly Haven, CC0-1.0 only.
- Runtime texture tier: 1K PBR by default, selective 2K PBR for low-triangle hero props with measured budgets.
- Hero replacement scope: main route, plaza, pond, and other deliberate focal areas.
- Fallback: procedural geometry must remain available when a request fails.
- Catalog: `assets/external-assets.json`.
- Fetch and optimize: `npm run assets:external`.
- Acceptance and current exclusions: `docs/EXTERNAL-ASSET-POLICY.md`.

Large source downloads are cached under `.cache/external-assets/` and never committed. Runtime GLBs, embedded textures, file-size limits, triangle limits, and Meshopt compression are enforced by `npm run validate:assets`.

## Blender conventions

```text
Unit scale: 1 Blender unit = 1 metre
Origin: grounded at (0, 0, 0)
Forward: +Z in the exported glTF runtime
Export preset: glTF 2.0 Binary (.glb)
Apply scale before export
Remove animation from object transforms unless intentionally root motion
```

File naming:

```text
public/models/world/characters/player_body_a.glb
public/models/world/characters/player_body_b.glb
public/models/world/pets/pet_fox.glb
public/models/world/pets/pet_rabbit.glb
public/models/world/props/bench_lod.glb
```

Required animation clip names:

```text
Idle
Walk
Run
TurnL
TurnR
Wave
Pet
Play
Sit
Sleep
Speak
PhotoPose
```

Required sockets / attachment bones:

```text
Socket_Head
Socket_Back
Socket_LeftHand
Socket_RightHand
Socket_Collar
Socket_Tail
```

## Runtime integration contract

- Load with `GLTFLoader`.
- Clone skinned instances with `SkeletonUtils.clone`.
- Use a separate `AnimationMixer` per character instance.
- Blend states with 120–220 ms crossfades.
- Procedural head look-at runs on top of the animation mixer.
- Do not use root motion for ordinary locomotion in the shared world; movement stays server-driven.
- Fade animation LOD by distance:
  - near: full skeleton and facial animation;
  - middle: locomotion only;
  - far: no mixer updates, simplified mesh or static pose.
- Pet material variants should reuse textures and use masks where possible.
- Treat Blender filenames and clip names as a versioned asset contract.

## Performance budgets

Desktop target / course-capable machine:

| Budget | Target |
|---|---|
| Visible full-detail avatars | 12 |
| Visible full-detail pets | 12 |
| Player LOD0 triangles | 20k–35k |
| Player LOD1 triangles | 8k–12k |
| Pet LOD0 triangles | 12k–25k |
| Texture size | 1k or 2k |
| Material count per character | ≤ 4 |
| Animation update LOD | 20m full, 45m reduced, beyond 45m none |

Mobile target:

- player and pet LOD0 triangle count reduced by 50%;
- max texture size 1k;
- max 6 full animation mixers active;
- bloom disabled;
- render scale 0.8–1.0.

## Validation requirements

Every imported asset must pass:

1. correct scale and floor contact;
2. no inverted normals;
3. no unweighted vertices;
4. animation clip presence and naming check;
5. duplicate socket check;
6. material/texture budget check;
7. LOD distance test;
8. skinning deformation at elbows, knees, neck and tail;
9. pet outfit clipping test in idle/walk/sit/sleep;
10. fallback avatar hidden whenever the animated GLB is active;
11. shoulder/elbow/hip/knee/ankle seam checks in idle, walk and wave;
12. foot-reference drift checks in automated world smoke;
13. browser screenshot regression.

## Current assets in this repository

Blender 5.3 now generates and exports:

| Asset family | Count | Rig | Clips |
|---|---:|---|---|
| Player variants | 3 | 45 bones | 14 |
| Pet species | 4 | 43 bones | 12 |

Current triangle budget:

| Asset | LOD0 triangles |
|---|---:|
| Player | ~34k |
| Pet | ~23k |

### Tree LOD and scene-wide atlas forest

`Island Tree 02` now drives both the five true 3D focal trees and a scene-wide instanced atlas forest for ordinary and seasonal trees:

| Tier | Runtime cost | Use |
|---|---:|---|
| Authored LOD0 | 57,151 triangles | five focal trees within 20 m |
| Eight-view impostor | 2 triangles per hero tree | focal trees beyond 20 m |
| Instanced atlas forest | 2 triangles per tree, one draw call for all 105 instances | ordinary, jacaranda, maple, plum and sakura trees |
| Procedural fallback | low-poly tree | atlas missing or failed |

The atlas contains eight camera-relative views at 45-degree intervals and 512 px per view (`4096x512` RGBA). It is baked offline from the existing runtime GLB, so the browser does not simplify geometry or run neural inference. Regenerate it with:

```bash
npm run assets:hero-lod
```

The atlas billboard faces the camera around the upright axis and selects the matching view tile. A small shader grades the canopy for green broadleaf, purple jacaranda, autumn maple and sakura variants while preserving the authored branch texture. The forest does not cast dynamic shadows; baked ground-contact AO keeps tree feet visually planted. `npm run validate:assets` enforces the `4096x512` RGBA layout and a 3 MiB budget; `smoke:world` checks hero high/impostor/fallback states, the 105-instance canopy forest, building foundation contacts and the measured triangle budget.

The rendered tree silhouette occupies only part of each atlas tile. Runtime scaling therefore uses the measured `14.5%` transparent ground margin: the quad is lowered by that amount so the visible trunk base, not the transparent tile edge, contacts the terrain. The same alignment applies to hero-tree impostors and all 105 instanced ambient trees.

### Architecture detail and grounding

The five authored zone landmarks use a budgeted near-detail pass on top of the procedural shells rather than multiplying full PBR assets at every distance:

| Detail | Placement | Runtime intent |
|---|---|---|
| Procedural facade color/bump maps | Spring studio, winter house, Jacaranda station | Adds plaster, paint and stone variation without another texture download |
| Roof shingle fields and ridges | Studio, winter house, Sakura waterside room | Breaks up large roof slabs at the close camera distance |
| Segmented stone footings | Studio, winter house, Sakura room, both autumn pavilions | Makes wall-to-ground contact readable and prevents floating silhouettes |
| Timber posts, braces, gutters and trims | Core buildings and station canopy | Adds structural scale cues around doors, eaves and windows |
| Window planters and platform edge blocks | Core buildings and station platform | Creates recognisable close-range detail with low triangle cost |
| Pavilion tile bands and curved eave fascias | Both autumn pavilions | Adds readable layering to the previously flat hexagonal roofs |
| Framed landmark signs | All 21 sign placements | Replaces placard-like panels with twin posts, cross-braces, a dark frame and inset label |
| Sculpted mountain ridges and baked snow grading | Inner foothills and far alpine ring | Replaces repeated plain cones with irregular ridges, vertex-colour light/shadow and integrated snow |
| Layered market-stall roofs and counters | Three Market Lane pavilions | Adds eight-sided canopy silhouettes, eave beams, counters, baskets and produce |
| Stage curtains, footlights and speakers | Central Little Stage | Replaces the plain platform with a readable performance assembly while preserving the existing walkable bounds |

The detail pass is shared-material and deterministic. `scripts/world-smoke.mjs` requires at least 400 roof tiles, 36 pavilion tile bands, 150 footing blocks, 6 window planters and 5 framed signs. It also checks that all seven audited landmarks have a measured foundation gap no greater than 0.12 m. This catches visual regression, missing close-range architecture and the prior tree/building floating class of bug.

External CC0 replacements are still installed asynchronously. When a replacement succeeds, its procedural fallback subtree is removed from the scene graph; when loading fails, the fallback remains intact. This reduces successful-load mesh bookkeeping from 767 to 468 meshes without changing the offline fallback path.

Current source and export locations:

```text
public/models/world/characters/player_a.glb
public/models/world/characters/player_b.glb
public/models/world/characters/player_c.glb
public/models/world/pets/pet_fox.glb
public/models/world/pets/pet_rabbit.glb
public/models/world/pets/pet_bear.glb
public/models/world/pets/pet_cat.glb
assets/blender-source/*.blend
```

## Runtime Compression

`npm run assets:build` now runs the optimizer automatically. To recompress existing exports independently, run:

```bash
npm run assets:optimize
npm run check:compression
```

The optimizer applies prune, deduplication, welding, and Meshopt high compression. UV attributes are retained because character micro-normal maps depend on them. The browser loader registers Three.js `MeshoptDecoder` for Home pets, world pets, world players, and mouth assets.

Latest compression pass:

| Package | Before | After | Reduction |
|---|---:|---:|---:|
| 12 runtime GLBs above 128 KiB | 33.14 MiB | 8.44 MiB | 74.5% |

Keep `.blend` sources under `assets/blender-source/`, never under `public/`.

## Current limitation

The new assets are real skinned Blender assets with fused voxel-remeshed surfaces, Catmull-Clark refinement and target-driven decimation. Player skins now use a continuous core, overlapping shoulder joints and clothing overlap at all major transitions. Runtime tangent-space micro-normal maps add fur, fabric, skin, leather and ground microdetail without changing mesh budgets. Hero trees now have a measured impostor LOD; character assets still do not include hand-sculpted facial detail, facial shape keys, authored fur/fabric PBR sets, high-fidelity hair, cloth simulation, or per-species mesh LODs.

The next milestone is therefore **asset refinement**, not another runtime-only visual pass.
