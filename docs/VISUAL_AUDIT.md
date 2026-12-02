# Visual Quality Audit

This audit is intentionally critical. Feature count cannot substitute for commercial visual quality.

## Current Comparison

| v4 — fused Blender characters | v6 — 22 zones, open-source hero props, batching, and sit interactions |
|---|---|
| ![World v4](screenshots/world-v4.jpg) | ![World v5](screenshots/world-v5.png) |

### Latest runtime validation

| Welcome Plaza | Play Garden | Nearby pet interaction | Rain |
|---|---|---|---|
| ![World v7](screenshots/world-v7.jpg) | ![Play Garden v7](screenshots/play-garden-v7.jpg) | ![Interaction v7](screenshots/interaction-v7.jpg) | ![Rain v7](screenshots/rain-v7.jpg) |

The v6 screenshot set was rejected after visual review because four willow trees appeared as tall exposed trunks with insufficient canopy attachment. The v7 run adds continuous willow crowns, hanging fronds, near-camera remote-player clipping protection, textured rain, and a rebuilt fountain.

The latest Playwright acceptance run checked the rendered output and the underlying scene state together. Visual inspection found connected tree trunks and canopies, connected player limbs, connected pet body parts, paw contact without an obvious floating gap, no duplicate fallback avatar, no remote-player face clipping into the first-person camera, and no visible static-collider penetration in the captured interaction sequence.

Measured scene checks:

| Check | Result |
|---|---:|
| Static colliders | 212 |
| Audited trees | 86 |
| Audited willow trees | 4 |
| Trees with detached or missing canopies | 0 |
| Willow canopy cores per tree | At least 5 |
| Willow foliage cards per tree | At least 410 |
| First-person remote-player occluders | 0 |
| Player lowest-foot height | 0.2161 m |
| Pet lowest-foot height | 0.0988 m |
| Player/pet foot-reference drift | 0.0097 m |
| Final pet static clearance | 0.0161 m |
| Last player static clearance | Approximately 0 m |
| Movement input latency (browser) | 76 ms |
| Movement input latency (in-engine) | 60.8 ms |
| Ambient residents | 9 |
| Observed pet micro-actions | 10 |

Visual regression rules now enforced by automation:

- Every tree must have at least two canopy cores and no trunk-to-canopy gap larger than 0.18 m.
- Every willow must have at least five canopy cores and at least 280 foliage cards.
- No visible remote player may be closer than 1.55 m to the first-person camera.
- Rain must use the named streak texture and splash-ring texture rather than untextured square points.

Character silhouette regression:

| Capture | IoU | Mean absolute error |
|---|---:|---:|
| Pet idle | 0.93890 | 0.01479 |
| Pet play | 0.94138 | 0.01457 |
| Pet walk | 0.92684 | 0.01576 |
| Player idle | 0.98651 | 0.00154 |
| Player sit | 0.98592 | 0.00135 |
| Player walk | 0.97463 | 0.00250 |
| Player wave | 0.98705 | 0.00156 |

The character capture test reported `fallbackVisible: false` and all 14 expected player clips were present. The numeric checks reduce the chance of accepting a visibly broken character, but they still do not replace an artist review of silhouettes, contact poses, and secondary motion.

## Improvements in the Current Build

- The world now includes 27 zones across roughly 168 m.
- Festival Green, Lavender Farm, Sunrise Terrace, and Crystal Falls were added.
- Static scenery batches by material, so trees, rocks, fences, and decorations no longer require hundreds of independent draw calls.
- The shadow camera follows the player and covers only the near field.
- GLB characters load by distance; low-cost fallbacks cover remote or loading states.
- Player, pet, and sign labels use distance culling.
- Particles are bounded, and distant characters do not emit footstep or mood effects.
- The initial camera distance was increased and now uses collider sweeps to avoid near-field tree and sign intersections.
- Home readiness and Field Notes feed the World HUD.
- The World route is lazy-loaded, so the Home screen does not load all world logic.
- Procedural environmental audio was added.
- Crystal Falls uses irregular rocks, a dynamic water-ribbon shader, foam, and looping mist.
- Players use a continuous core skin, continuous arms, four-bone weights, and overlapping shoulder ball joints.
- The procedural fallback and GLB player can no longer render simultaneously in third-person mode.
- Deterministic residents, perched birds, and pet micro-actions add life without desynchronizing clients.
- A high-DPI render ceiling works with frame-rate-driven dynamic resolution.
- New zones have distinct composition, color, and interaction anchors.
- Willow trunks now terminate inside multi-core, high-cardinality canopies with hanging fronds; tree connectivity is audited automatically.
- First-person rendering hides overly close remote avatars to prevent face and torso clipping through the camera.
- Rain uses a streak texture and ring-shaped ground splashes instead of square untextured particles.
- The central fountain uses a tapered water column, ten merged arc jets, and impact rings instead of a floating orb.
- Character fur, fabric, skin, leather, and hair materials now receive deterministic tangent-space micro-normals at runtime.
- Grass, paths, stone, wood, and bark receive independent high-frequency micro-normal layers while retaining their existing macro albedo and bump detail.
- Character smoke requires at least 60 percent normal-mapped material coverage; the latest run reports 66.7 percent for players and 75 percent for pets.
- World smoke requires at least five normal-mapped environment materials; the latest run reports eight.
- Asset validation now rejects skinned primitives without texture coordinates, protecting runtime detail maps from silently becoming inert.
- A catching-up pet is hidden inside 3.2 m in first-person view instead of passing through the camera or obscuring the lower-right interaction area.

## Automated Performance Evidence

The test environment is macOS with headless Google Chrome and SwiftShader/WebGL. It does not represent a discrete GPU.

Single-context zone samples:

| Zone | Headless FPS |
|---|---:|
| Festival Green | about 19–22 |
| Lavender Farm | about 16–23 |
| Sunrise Terrace | about 16–25 |
| Crystal Falls | about 6–12 |

Two concurrent WebGL contexts reduce headless FPS further because they share software rendering resources. The project does not claim 60 FPS on commercial hardware. It claims that batching, LOD, fallback hiding, and adaptive quality reduced previous costs and created a measurable baseline.

## Still Not Market Quality

### Severity 1 — Blocks a Premium Claim

1. **Blender characters remain generated low-poly assets.** They lack hand sculpting, production UVs, facial blend shapes, hair/cloth simulation, and detailed secondary motion.
2. **Animation remains procedurally generated.** Walk, run, turn, sit, and social actions do not have professional animator polish or full foot locking.
3. **Crystal Falls still reads as assembled procedural rocks.** Irregular geometry helps, but it does not replace an authored cliff kit.
4. **Lavender Farm remains symbolic.** The greenhouse lacks realistic glass reflection, mullions, soil depth, and vegetation density.
5. **World-pet identity now matches all 10 Home species, but skeletal animation depth is limited.** The shared models use a procedural world-action layer rather than production clips for every species.
6. **No NavMesh or full IK.** Pet steering and pose grounding are not commercial behavior quality.
7. **No production mobile UX.** Small-screen usability needs dedicated testing.

### Severity 2 — Clearly Visible Gaps

8. Tree canopies still expose low-poly structure at close range.
9. Water lacks advanced depth, foam-field, refraction, and reflection systems.
10. Lighting is mostly a weather palette; there is no local baked or interior GI.
11. Ground and path textures repeat at close range.
12. Residents can still cluster in a few areas.
13. Most buildings are open scenery without enterable interiors.
14. Procedural wind and bird audio are ambience, not a complete sound design system.
15. Character and pet VFX remain sprite-based rather than material-level VFX.
16. Camera collision uses simplified collider sweeps, not full mesh raycasts. Dense branches and architecture can still intersect.
17. Characters do not have complete IK or foot locking; contact relies on animation plus simplified grounding correction.
18. Clothing and skin are layered shells. This is stable for the course asset, but not production-grade garment topology.

### Severity 3 — Product-Scale Work

19. Static movement authority exists, but dynamic-body anti-cheat and replay validation do not.
20. No spatial hash, transparent sharding, or cross-process handoff.
21. No accounts, cloud saves, or stable identity.
22. A moderation console exists; staffing, response-time commitments and real-device evidence remain open.
23. No long-running soak test, crash recovery, or versioned live operations.
24. No content-authoring tools or commercial operations requirements.

## Next Visual Acceptance Bar

The next visual pass should not add more HUD. It should satisfy:

- at least one hand-sculpted player and one hand-sculpted pet;
- facial shape keys, three LODs, and PBR textures;
- authored passes for Welcome Plaza, Crystal Falls, Festival Green, and Lavender Farm;
- no foreground tree or sign obstruction in the initial frame;
- NavMesh/navigation and collision regression coverage;
- per-scene draw-call budgets;
- fixed-camera character silhouette and action regression;
- GLB binary weight normalization and joint-index validation;
- real-device 45–60 FPS evidence;
- a ten-minute multi-client stability test;
- clear separation between a strong course project and a commercial product.
