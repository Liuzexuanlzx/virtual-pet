# Audio And Model Acceptance

Assessment date: 2026-11-26

Scope: the live Sunny Meadow UI, procedural audio routing, character/rig assets, external CC0 props, and a single current-world visual contact sheet.

## Verdict

Audio now has a verifiable event-to-sound mapping, but it is still a stylised procedural soundscape rather than a complete commercial sound-design system. Modeling passes the technical asset gates, but the visual bar is still clearly stylised and below authored commercial quality.

The correct course-project label is **technically complete vertical slice with visible production-art debt**.

## Audio Acceptance

| Layer | Implemented behavior | Acceptance |
|---|---|---|
| Meadow wind | Continuous filtered noise with day, sunset, rain and night timbre changes | Covered by `smoke:audio` state assertions |
| Rain | Dedicated high-pass rain layer fades in when the shared world enters rain | Covered by live weather-button test |
| Water proximity | Pond, fountain, lake, creek and falls add a filtered water bed as the player approaches | Covered by mixer state test |
| Movement | Walk and run use different footstep cadence; footsteps stop when movement stops | Covered by live keyboard test |
| Enter cue | Soft two-note arrival cue after an explicit entry gesture | Covered by `smoke:audio` |
| Pet / play / wave | Local interaction actions emit distinct short cues | Cue mapping is automated; manual listening still required |
| Dance / cheer / point / throw / trick | Emote actions emit distinct cues | Cue mapping is automated; manual listening still required |
| Sitting | Seat action and keyboard shortcut emit a low transition cue | Covered in the shared action path |
| Mute | Mute fades the master gain and stops footstep scheduling | Covered by live HUD test |

`npm run smoke:audio` runs with WebAudio unavailable in headless Chrome, so it verifies deterministic routing, weather, motion cadence, proximity level, cue selection and mute state. It does not prove subjective loudness, timbre or device-specific audio rendering. A short manual listening pass on speakers and headphones is still required.

### Audio gaps

- No HRTF or full point-source propagation; water has stereo pan and proximity gain, while weather remains global.
- Footsteps now vary procedurally by grass, stone, wood and path, but there are no authored samples or footstep-event metadata.
- No species-specific pet vocalisations; pitch is varied procedurally by species.
- No music system, stingers, ambience transitions by zone, or ducking.
- No browser autoplay/fallback matrix across Safari, iOS and muted devices.
- No captions or sound-event accessibility preferences beyond the global mute.

## Model Acceptance

Technical asset checks pass:

- 3 player GLBs with 45 bones and 14 clips each.
- 4 world pet GLBs with 43 bones and 12 clips each.
- Home pets share their runtime model with the World renderer; all 10 species retain their appearance.
- Skin weights are present and validated at 1.0 sum for the runtime assets.
- Home-only pillow/cushion geometry is filtered from World, with smoke-test evidence `homePadMeshes: []`.
- 6 CC0 external props pass texture, Meshopt, triangle and file-size budgets, including the lightweight Fern 02 ground asset.
- The latest world smoke run renders at 3840×2160 and reports connected character silhouettes.

Visual acceptance is more cautious. The current contact sheet shows:

1. Tree canopies now use displaced organic cores with varied scale and tone; repetition is reduced, but they still read as stylised low-poly foliage.
2. Clouds now have 8 seeded variants, 64 displaced puffs and vertex-color shading; they remain stylised soft forms rather than volumetric weather.
3. The first-person view now uses segmented finger groups, tapered forearms, rounded palms and skin/fabric normal maps; the silhouette is improved but not hand-authored.
4. The water surface now uses a transparent depth layer, animated bump/roughness and foam/ripples; reflection and refraction remain limited because the expensive transmission pass was removed for frame rate.
5. Pet bodies are cohesive, but faces, fur, paws and secondary motion remain below authored commercial quality.
6. Ground, path and stone materials are intentionally stylised and repeat at close range.
7. The world has improved focal props, but most background buildings and vegetation remain procedural kit pieces.
8. Simplified colliders protect gameplay, not the exact silhouette of every branch or prop.

### Resolved in this pass

- Procedural canopies no longer use identical regular icosahedron silhouettes.
- Cloud geometry has deterministic per-instance deformation and vertex-color variation.
- Water keeps a readable depth layer without the expensive transmission render pass.
- First-person hands have eight segmented finger groups and surface normal maps.
- A one-time 64px environment probe now supplies scene-derived reflections without per-frame tracing.
- Fern 02 adds a selective CC0 near-ground vegetation accent.
- Hero-tree LOD switches between the high-detail GLB and the procedural fallback at 48 m; the smoke test confirms both sides.
- Audio now has weather, proximity water, surface-aware footsteps, interaction and mute coverage with a dedicated smoke test.

### Model priority

| Priority | Work | Why |
|---|---|---|
| P0 | One hand-authored player and one hand-authored pet with facial shape keys and three LODs | Proves the art-direction target rather than extending procedural breadth |
| P0 | Replace the most visible near-field trees and clouds with 3–5 authored variants | Procedural variation is improved; authored hero silhouettes remain the next art leap |
| P0 | Add a real water shader pass with depth tint, reflection/refraction or a convincing stylised equivalent | The stylised depth layer is in place; reflection/refraction remains open |
| P1 | Add foot IK and surface contact for slopes, bridges and seats | Current grounding is corrected but not fully authored |
| P1 | Add per-zone prop kits, decals and hand-authored foreground composition | Improves perceived density without raising global triangle count |
| P1 | Add LOD/impostor variants for trees, buildings and distant props | Protects frame rate as visual scope grows |
| P2 | Add authored footstep surfaces, pet vocalisations and spatial audio | Makes interaction feel materially connected |

## Measured Acceptance

| Check | Final result |
|---|---:|
| Cloud groups / puffs / variants | 8 / 64 / 8 |
| First-person finger groups / hand meshes | 8 / 20 |
| First-person hand normal-mapped materials | 4 / 8 |
| World normal-mapped materials | 23 / 81 (28.4%) |
| External CC0 assets | 6, including Fern 02 |
| External texture payload | Island Tree JPEG; other color/ORM WebP; normals JPEG; 23.95 MB public payload |
| Static environment probe | enabled / 4 bakes during weather sweep |
| Water depth layer / opacity | enabled / 0.80 |
| Environment mesh budget | 308 meshes |
| Standalone performance test | 59.14 FPS / 16.91 ms median over five runs |
| Frame percentiles | p50 16.7 ms / p95 19.1 ms median (17.6-21.9 ms range) / p99 23.0 ms median |
| World smoke frame time | 18.26 ms in the LOD and capture run |
| Audio footstep surface in plaza | stone |
| Audio water pan test | -0.45 stereo pan |

These checks keep the visual improvement inside the existing performance budget. Water deliberately avoids `transmission`: the transmission pass reduced the standalone test to about 43 FPS, so it was replaced by a layered transparent standard material.

## Acceptance Commands

```bash
npm run verify
npm run smoke:audio
npm run smoke:character
npm run smoke:world
npm run smoke:performance
```

Current interpretation:

- **Engineering acceptance:** pass.
- **Functional audio acceptance:** pass for routing and state, manual listening pending.
- **Art-direction acceptance:** not yet commercial; the next pass should be authored hero content, not more procedural area count.
