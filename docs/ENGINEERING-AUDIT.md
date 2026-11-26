# Engineering Cleanup And Launch-Readiness Audit

Assessment date: 2026-11-25

Scope: tracked source, assets, generated files, dependencies, build output, multiplayer hot paths, CI scripts, and the 50-gate product audit.

## Verdict

The repository was materially oversized for what the deployed application actually uses. This pass removed generated exports, development-only galleries from the production build, unreachable UI scaffolding, unused dependencies, stale screenshots, and duplicated large assets. It also replaced unconditional multiplayer scans with indexed candidate queries and removed several per-frame allocation and all-entity scan hot spots.

The prototype is stronger as an engineering artifact, but it is still not safe to launch as a public multiplayer product. The main blockers are identity, server authority, moderation, cloud persistence, public deployment, real-device performance evidence, and production-grade character content.

## Measured Cleanup

| Artifact | Before | After | Change |
|---|---:|---:|---:|
| `public/` payload | about 89 MB | 11.2 MiB | about 87% smaller |
| Production `dist/` | about 103 MB | 12.7 MiB | about 88% smaller |
| Documentation screenshots | about 19 MB | about 4.6 MB | about 76% smaller |
| Main CSS bundle | 132.45 KB | 72.50 KB | about 45% smaller |
| Source tree | about 976 KB | about 660 KB | about 32% smaller |
| Tracked/indexed files | 263 | about 166 after commit | about 37% fewer |

The source cleanup removes more than 9,000 lines of unreachable UI scaffold and development code.

## Removed Or Reworked

### Source and dependencies

- Removed 51 unreachable `src/components/ui` files, leaving only the dialog and switch components actually used by the app.
- Removed the unused mobile hook and unreachable Park page.
- Removed 107 npm packages that were only referenced by unused UI scaffolding.
- Removed tracked generated bundles `.pet-export.mjs` and `.rest-export.mjs`; esbuild now creates temporary bundles in ignored `.cache/`.

### Assets

- Removed the unused 10.9 MB `bitsy.stl` print source.
- Removed unused background images and root preview images.
- Removed 24 stale documentation screenshots and verified every retained screenshot is referenced.
- Stopped shipping 10 complete open-mouth GLBs, about 25 MB total. The app now ships only the 10 runtime mouth assets, about 0.75 MB.
- Complete mouth exports remain reproducible with `MOUTH_FULL_EXPORT=1 npm run assets:mouths`.
- Blender `.blend` sources moved from the public web root to `assets/blender-source/`, removing 6.2 MB of files browsers never request.
- Twelve runtime GLBs were processed with prune, dedup, weld, and Meshopt high compression: 33.14 MiB to 8.44 MiB, a 74.5% reduction.
- UV attributes are explicitly preserved because runtime normal maps depend on them.
- Removed local `.blend1` backups and added repository hygiene checks to prevent generated or duplicate large files from returning.

### Production boundary

- Mouth and play-scene galleries remain available through the Vite dev server but are excluded from the production multi-page build.
- Vendor code is split into React, Three.js, and UI chunks so application changes do not invalidate the largest immutable dependencies.

## Algorithm And Runtime Optimizations

### Identity, collision, and scene fidelity

- All 10 Home pet species now rebuild in the World from the same model, dye zones, size, and accessory placement. The old four-family visual substitution is removed.
- Home-only pillow/base meshes are filtered from the World model and the remaining body is re-grounded, while Home retains the original presentation.
- Ten data-driven motion profiles cover trot, hop, waddle, prowl, hover, wriggle, and scurry behavior with species-specific speed, gait, sway, turn and tail rates.
- World actions, gaze, head tilt, sniff, ear flick, and catch-up behavior run on the shared Home rig.
- Static collision queries use an 8m spatial grid over 230 colliders instead of scanning the full world for every movement substep.
- Players and pets are dynamic colliding bodies with species/size-aware radii. Three separation passes resolve all player-player, player-pet, and pet-pet overlaps before static push-out.
- First-person pet visibility now hides the Home-matched model when it would obstruct the camera.
- Detail additions include slatted benches with armrests and cushions, layered fountain geometry with a continuous stone rim, secondary twig branches, raised planters, grassy collision mounds, and opaque merged volume clouds.
- Bounded wind gusts spawn at weather-aware intervals and animate 20-42 fluttering leaves from shared textures.
- Water adds animated roughness/normal strength, four shore-foam rings and ten staggered expanding ripple rings.
- Photo capture can switch the renderer to 3840x2160, render a true 4K PNG, and restore the adaptive real-time resolution afterward.
- World smoke validates all 10 pet species, static and dynamic clearance, 1024px environment textures, a maximum 1024px cached shadow map, and bounded actor/foliage detail.

### Multiplayer interest queries

The server previously scanned every connected presence whenever a presence changed. The new `PresenceSpatialIndex` maintains:

- a same-zone session set for the `same zone OR within 42 m` rule;
- spatial buckets sized from the interest radius;
- O(1) player/pet target lookup for interaction validation.

Presence normalization now also binds player and pet IDs to the session ID, validates the session format, and rejects a second live socket claiming an existing session. This removes a direct identity/target-index spoofing path from the prototype protocol.

This does not remove the legitimate linear fan-out when every player is in the same zone. It removes the unconditional scan across unrelated zones and distance buckets.

Measured with three distant groups:

| Clients | Visible peers | Average candidate sessions | Full-scan comparison | Dropped packets |
|---:|---:|---:|---:|---:|
| 64 | 20-21 | about 27 | 64 | 0 |
| 192 | 63 | 80.3 | 192 | 0 |

The 192-client synthetic run completed in about 2.1 seconds with 12,096 presence deltas, no dropped packets, and no slow-client closures. The production safety cap remains 64 until browser soak and device evidence justify raising it.

### Broadcast serialization

Shared broadcasts now serialize JSON once per broadcast instead of once per recipient. This removes repeated serialization for world metadata, weather, world chat, activities, and other fan-out packets.

### Client frame hot paths

- Player and pet gaze selection changed from scanning all players and pets for every creature to O(1) owner/local-player targets.
- Per-pet facing and side vectors now reuse scratch objects instead of allocating new vectors each frame.
- First-person visibility probes reuse one vector instead of cloning player and pet positions every frame.
- Pet steering writes into the existing target vector instead of cloning it for each update.

## Verification

Completed successfully:

- `npm run lint`
- `npm run check:data`
- `npm run check:hunger`
- `npm run check:hygiene`
- `npm run check:compression`
- `npm run build`
- `npm run validate:assets`
- `npm run smoke:character`
- `npm run smoke:world`
- `npm run smoke:resolution`
- `npm run smoke:ws`
- 24/64/192-client synthetic load runs
- 240 rest-pose geometry checks with temporary full mouth exports
- Duplicate-session rejection in the 64- and 192-client load suites
- Browser rendering, animation, skinning, and UV checks for all Meshopt-compressed runtime GLBs

The English-only repository check remains blocked by two historical commit subjects already pushed to `origin/main`. Fixing that requires explicit approval for a message-only history rewrite and `force-with-lease`; it is not a source-code failure.

## Launch Distance

These percentages are engineering judgement, not marketing measurements. They assume a small team maintaining one region and a single logical world.

| Milestone | Readiness | Meaning |
|---|---:|---|
| Course/demo build | about 90% | Strong live demo with documented boundaries |
| Invite-only staging | about 55% | Needs public hosting, basic auth, telemetry, and operational runbook |
| Public beta | about 40% | Needs cloud saves, moderation, server authority, mobile evidence, and support flows |
| Commercial launch | about 25% | Needs production art, content scale, live operations, compliance, and sustained performance |

### Minimum path to invite-only staging

Estimated 2-3 engineering weeks:

1. Deploy static frontend and persistent WebSocket service.
2. Add external uptime/error monitoring and release version display.
3. Add GitHub OAuth or passkeys plus short-lived WebSocket tickets.
4. Add a minimal moderation queue and server-side report evidence.
5. Add a 30-minute browser/socket soak test and rollback runbook.

### Minimum path to public beta

Estimated 2-4 months for a small team:

1. Managed Postgres saves, schema migrations, export, deletion, and backups.
2. Server movement envelopes, zone validation, and interaction replay protection.
3. Real-device performance budgets for desktop and mobile.
4. Resumable first-session goals and clearer onboarding.
5. Moderation, blocking, impersonation controls, privacy copy, and support workflow.
6. Character LODs, authored PBR sets, facial controls, and contact polish.

### Minimum path to commercial launch

Estimated 6-12+ months depending on content ambition:

- a real production art pipeline and content kit;
- live operations, analytics, experiments, and customer support;
- security review, privacy/compliance review, and abuse response;
- multi-region or sharded capacity only after measured demand;
- accessible onboarding, localization, payment/business decisions if monetized, and long-term content cadence.

## Release Recommendation

Do not present this build as a public production MMO. The appropriate next release is a clearly labeled invite-only staging build with guest or OAuth identity, a 30-50 browser cap, visible operational status, and a documented rollback path.

