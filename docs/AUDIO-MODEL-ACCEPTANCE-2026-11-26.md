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

- No true 3D panning or HRTF; water and weather are proximity-based rather than positioned point sources.
- No authored footstep samples for grass, stone, wood and bridge surfaces.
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
- 5 CC0 external props pass texture, Meshopt, triangle and file-size budgets.
- The latest world smoke run renders at 3840×2160 and reports connected character silhouettes.

Visual acceptance is more cautious. The current contact sheet shows:

1. Tree canopies still read as repeated low-poly core clusters at mid and close range.
2. Clouds are recognisable but remain soft merged blobs with limited internal detail.
3. The first-person arms and hands are readable but have blocky cuffs and simplified finger silhouettes.
4. The fountain water surface is a clean stylised disk; reflections, refraction and depth layering are limited.
5. Pet bodies are cohesive, but faces, fur, paws and secondary motion remain below authored commercial quality.
6. Ground, path and stone materials are intentionally stylised and repeat at close range.
7. The world has improved focal props, but most background buildings and vegetation remain procedural kit pieces.
8. Simplified colliders protect gameplay, not the exact silhouette of every branch or prop.

### Model priority

| Priority | Work | Why |
|---|---|---|
| P0 | One hand-authored player and one hand-authored pet with facial shape keys and three LODs | Proves the art-direction target rather than extending procedural breadth |
| P0 | Replace the most visible near-field trees and clouds with 3–5 authored variants | Repetition is visible in every screenshot |
| P0 | Add a real water shader pass with depth tint, reflection/refraction or a convincing stylised equivalent | The fountain is a focal object |
| P1 | Add foot IK and surface contact for slopes, bridges and seats | Current grounding is corrected but not fully authored |
| P1 | Add per-zone prop kits, decals and hand-authored foreground composition | Improves perceived density without raising global triangle count |
| P1 | Add LOD/impostor variants for trees, buildings and distant props | Protects frame rate as visual scope grows |
| P2 | Add authored footstep surfaces, pet vocalisations and spatial audio | Makes interaction feel materially connected |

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
