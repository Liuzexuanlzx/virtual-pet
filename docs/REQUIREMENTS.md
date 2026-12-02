# Virtual Pet — Shared World Requirements

This document turns the shared-world product concept into testable requirement-level work. It is intentionally broader than what a course prototype can finish.

Status legend:

- ✅ Implemented in this prototype
- 🟡 Partial, simulated, or limited implementation
- ⬜ Planned / design-only

Priority legend:

- **P0** — required for the course demo
- **P1** — useful if there is time
- **P2** — full product / future work

## 1. World and session

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| W-01 | Entering the world from Home places every player in one public world; no room list or room code. | P0 | ✅ | `/world`; WebSocket primary + BroadcastChannel fallback |
| W-02 | Each browser tab receives a temporary unique player session ID. | P0 | ✅ | `crypto.randomUUID()` in `src/pages/World.tsx` |
| W-03 | The HUD shows current online count and updates when a second tab joins or leaves. | P0 | ✅ | Server `world-meta` + two-context smoke test |
| W-04 | New players spawn in distributed safe positions instead of overlapping. | P0 | ✅ | `spawnPointFor()` in `src/three/world.ts` |
| W-05 | A new client receives the current nearby player and pet state shortly after joining. | P0 | ✅ | First presence triggers nearby state exchange; two-context test |
| W-06 | A leaving client is removed and its pet is cleaned up. | P0 | ✅ | `leave` packet + 1.8s stale presence pruning |
| W-07 | World capacity has an explicit maximum and an overflow/queue state. | P1 | ✅ | 64-client cap + `server-full` close reason |
| W-08 | Reconnecting restores the same persistent player identity and safe position. | P1 | ✅ | `worldSession.ts` restores identity, position, view, activity and seated state; `smoke:session` |
| W-09 | The world has a shared clock for patrols and events. | P1 | 🟡 | Bot patrol uses wall-clock time; no protocol clock |
| W-10 | World reset is a global, auditable action rather than a local debug action. | P2 | 🟡 | Debug reset only affects the current client |
| W-11 | Friends can locate one another and meet in the same public world. | P2 | ⬜ | Needs a persistent social graph |

## 2. World map and navigation

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| MAP-01 | A full-screen world map opens without listing rooms or instances. | P0 | ✅ | `src/components/WorldMap.tsx` |
| MAP-02 | The map artwork matches the physical meadow layout. | P0 | ✅ | SVG map + same coordinates as 3D world |
| MAP-03 | All twenty functional zones appear on the map. | P0 | ✅ | Data-driven `WORLD_ZONES` |
| MAP-04 | POIs have type icons, names and descriptions. | P0 | ✅ | `WORLD_POIS` |
| MAP-05 | The player marker updates its position from the live world snapshot. | P0 | ✅ | `worldToMap()` |
| MAP-06 | The player marker rotates to match the avatar heading. | P0 | ✅ | `playerRotation` |
| MAP-07 | The player's pet is displayed as a separate map marker. | P0 | ✅ | Pet snapshot marker |
| MAP-08 | Selecting a POI sets a destination and draws a route hint. | P0 | ✅ | Waypoint line + 3D destination ring |
| MAP-09 | A prototype travel shortcut can move the player to a POI for demo purposes. | P0 | ✅ | `teleportToPoi()` |
| MAP-10 | A minimap is available inside the world HUD. | P1 | ✅ | `WorldMiniMap` |
| MAP-11 | The map can zoom and pan. | P1 | ✅ | Wheel/buttons, drag pan, touch pan and reset controls |
| MAP-12 | Active events appear on the map. | P1 | ✅ | Live fetch marker on the Play Garden |
| MAP-13 | Friend, party and blocked-player visibility rules are represented on the map. | P2 | 🟡 | Blocked entities are hidden; no friend layer |
| MAP-14 | Map labels remain readable at small screen sizes. | P1 | 🟡 | Desktop reviewed; mobile needs more testing |
| MAP-15 | Map metadata is data-driven rather than hard-coded into the SVG. | P1 | ✅ | Zone/POI configuration in `worldData.ts` |

## 3. 3D scene and environment construction

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| SC-01 | Use a consistent stylised scale and material language across all assets. | P0 | ✅ | `worldBuilders.ts` |
| SC-02 | Use reusable modular primitives for paths, trees, signs, benches and lamps. | P0 | ✅ | Builder functions |
| SC-03 | Build a continuous ground plane with a safe world boundary. | P0 | ✅ | 168m diameter ground + clamped bounds |
| SC-04 | Build a Welcome Plaza with a map board, benches and spawn area. | P0 | ✅ | Plaza geometry |
| SC-05 | Build a central meadow and fountain social area. | P0 | ✅ | Fountain + meeting ring |
| SC-06 | Build a Play Garden with hoops, a tunnel and fences. | P0 | ✅ | Play Garden geometry |
| SC-07 | Build a Quiet Rest area with canopy, beds and benches. | P1 | ✅ | Rest geometry and props |
| SC-08 | Build a Ripple Pond with water material, stones and lily pads. | P1 | ✅ | Pond geometry |
| SC-09 | Build a Little Stage with platform, steps, lights and banner. | P1 | ✅ | Stage geometry |
| SC-10 | Build a Memory Corner with a large photo backdrop and lights. | P1 | ✅ | Photo-corner geometry |
| SC-11 | Build a Whisper Grove with trees, lamps and a looping path. | P1 | ✅ | Grove geometry |
| SC-12 | Provide readable 3D signs for major zones. | P0 | ✅ | `makeSign()` |
| SC-13 | Ensure main paths connect the plaza and all functional zones. | P0 | ✅ | Path geometry |
| SC-14 | Collision blocks the world boundary, fountain and deep pond. | P0 | ✅ | 549 compound segments, multi-pass cluster resolution + per-segment sweep |
| SC-15 | Collision covers trees, benches, fences and stage edges. | P1 | ✅ | Rotated linear capsules for long furniture/logs + static/dynamic soak audit |
| SC-16 | A navigation mesh or equivalent path graph covers all walkable areas. | P1 | 🟡 | Steering-only pet movement |
| SC-17 | Lighting supports a clear daytime baseline. | P0 | ✅ | Hemisphere + directional lighting |
| SC-18 | Weather supports clear, sunset, rain and lantern night. | P1 | ✅ | `setWeather()` + rain particles + fireflies |
| SC-19 | Zone ambience and spatial audio are present. | P1 | 🟡 | Weather/rain layers, proximity water, movement footsteps and event cues; HRTF/3D panning remains future work |
| SC-20 | Distant objects use LODs and aggressive culling. | P1 | 🟡 | Label distance culling only |
| SC-21 | Scene data exposes POIs, spawn points and interactable anchors. | P0 | ✅ | `WORLD_POIS`, zone metadata |
| SC-22 | An automated asset validation pass checks missing materials and invalid IDs. | P2 | ⬜ | Future pipeline work |
| SC-23 | The scene meets an explicit memory, draw-call and load-time budget. | P1 | 🟡 | FPS shown; no automated budget |
| SC-24 | Wildflower Rise has flower beds, a pergola, seating and moving butterflies. | P1 | ✅ | New authored-in-code zone |
| SC-25 | Sunset Orchard has fruit trees, picnic furniture and warm lantern light. | P1 | ✅ | New authored-in-code zone |
| SC-26 | Great Oak has a large tree, branch structure, ring seating and stone details. | P1 | ✅ | New authored-in-code zone |
| SC-27 | Willow Creek has a curved stream, reeds and a walkable timber bridge. | P1 | ✅ | New authored-in-code zone |

## 4. Player avatar and control

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| PL-01 | Every player has a visible 3D avatar and nameplate. | P0 | ✅ | `createPlayerAvatar()` |
| PL-02 | First-person WASD / arrow movement is relative to the current view direction. | P0 | ✅ | `WorldScene.updateLocalPlayer()` + view yaw |
| PL-03 | Shift increases movement speed. | P0 | ✅ | Run state |
| PL-04 | A camera follows the player, supports drag orbit and wheel zoom. | P0 | ✅ | `updateCamera()` |
| PL-05 | The camera cannot clip through the ground or major boundaries. | P1 | 🟡 | Camera height is clamped indirectly; no full camera collision |
| PL-06 | Player walk and run animations respond to movement. | P0 | ✅ | Procedural limb swing |
| PL-07 | Remote player positions and rotations are smoothed across clients. | P0 | ✅ | Two-tab test |
| PL-08 | Remote player animation states such as wave and petting are shown. | P1 | ✅ | `triggerInteraction()` |
| PL-09 | Players can select a custom avatar outfit or colour. | P2 | ⬜ | Only a generated display colour exists |
| PL-10 | Touch-screen movement controls are available. | P1 | ✅ | Mobile D-pad |
| PL-11 | Players cannot permanently block paths or crowd other players. | P1 | ✅ | Client and server dynamic separation, spawn spacing and correction telemetry |
| PL-12 | Each player receives a distinct procedural skin, hair, clothing and accessory palette from their identity. | P1 | ✅ | `createPlayerAvatar(color, seed)` |
| PL-13 | Player heads turn toward the nearest nearby entity. | P1 | ✅ | Procedural gaze tracking |
| PL-14 | Players blink, breathe, swing limbs and animate their mouth while speaking. | P1 | ✅ | Hierarchical limb and face rig |
| PL-15 | Three player variants are Blender-authored skinned meshes with a real Armature and source `.blend` file. | P0 | ✅ | `player_a/b/c.glb` + source blends |
| PL-16 | Player assets include Idle, Walk, Run, Wave, Pet, Play, Sit, Sleep, Speak, PhotoPose, Dance, Cheer, Point and Throw clips. | P0 | ✅ | 14 validated GLB clips |
| PL-17 | Runtime uses AnimationMixer crossfades between player locomotion and social actions. | P0 | ✅ | `AnimatedWorldRig` |
| PL-18 | Per-player material tinting changes clothing and accents on cloned skinned instances. | P1 | ✅ | Runtime material clone/tint |
| PL-19 | Player animation update rate drops with distance from the local player. | P1 | ✅ | Animation LOD |
| PL-20 | Player skin, shirt, pants and hair use fused smooth surfaces instead of visibly intersecting primitives. | P1 | ✅ | Voxel remesh + Catmull-Clark + soft weights |
| PL-21 | Players can jump with Space or a mobile button, follow a gravity-driven arc, land cleanly, and replicate height/action to nearby clients. | P0 | ✅ | `WorldScene.requestJump()` + mobile Jump control + movement smoke |

## 5. Pet presence and behaviour

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| PET-01 | Every player carries one pet into the world. | P0 | ✅ | Local + remote pet presence |
| PET-02 | Each pet is bound to exactly one owner. | P0 | ✅ | `ownerId` |
| PET-03 | Pet name, species, colour and outfit persist from Home. | P0 | ✅ | Existing `PetCustom` sent over presence |
| PET-04 | Pet follows the owner at a reasonable distance. | P0 | ✅ | Follow target |
| PET-05 | Pet can be recalled to the owner. | P0 | ✅ | `recallPet()` |
| PET-06 | Pet performs autonomous idle, wander and stop behaviour. | P0 | ✅ | Wander target timer |
| PET-07 | Pet avoids the fountain and deep water. | P0 | ✅ | Server collision authority plus client multi-pass resolution |
| PET-08 | Pet pathfinding handles trees, benches, fences and stairs. | P1 | 🟡 | A* grid, collision-aware replanning and separation are implemented; stair/slope polygons remain |
| PET-09 | A stuck pet automatically recovers or teleports to its owner. | P0 | ✅ | Distance-based recovery |
| PET-10 | Pet express mood through movement and body animation. | P1 | ✅ | `tickRig` + excited/happy/sleepy |
| PET-11 | Pet can receive sit, stay and trick commands. | P1 | 🟡 | Recall only |
| PET-12 | Pet clothing has sockets, compatibility rules and clipping checks. | P1 | 🟡 | Existing Home outfit system reused; no automated clipping test |
| PET-13 | Pet can use beds, tunnels, hoops, toys and the shared ball. | P1 | 🟡 | Ball/fetch only |
| PET-14 | Pet has a social battery and can become overwhelmed by crowds. | P2 | ⬜ | Not implemented |
| PET-15 | Pet ownership and appearance are synchronized to all clients. | P0 | ✅ | Presence broadcast |
| PET-16 | A pet despawns safely when its owner disconnects. | P0 | ✅ | Stale-presence removal |
| PET-17 | Pet-to-pet relationships persist between sessions. | P2 | ⬜ | No social graph storage |
| PET-18 | Distant pets use lower animation and render detail. | P1 | 🟡 | Label culling only |
| PET-19 | Pet head/eye attention follows nearby people and companions and blinks over time. | P1 | 🟡 | Supported by procedural pet rigs and shared eye animation |
| PET-20 | Each pet has its own aura, footprint dust and occasional mood particle effect. | P1 | ✅ | Per-pet aura and effect timers |
| PET-21 | Four pet species are Blender-authored skinned quadruped meshes with real Armatures and source `.blend` files. | P0 | ✅ | Fox/rabbit/bear/cat GLBs |
| PET-22 | Pet assets include Idle, Walk, Run, Sit, Sleep, Greet, Play, Pet, Speak, Dance, Beg and Spin clips. | P0 | ✅ | 12 validated GLB clips |
| PET-23 | Pet runtime selects actions from follow, fetch, mood, social and sleep state. | P0 | ✅ | Pet animation state mapping |
| PET-24 | All ten Home pet species have bespoke skinned world assets rather than mapped species families. | P1 | ⬜ | Four species baseline currently |
| PET-25 | Pet body, head, legs, ears and tail use a fused skinned surface with smooth joint weights. | P1 | ✅ | Voxel remesh + soft weights |

## 6. Interactions

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| INT-01 | Clicking a pet or player selects it and shows a highlight ring. | P0 | ✅ | Raycast + selection ring |
| INT-02 | Nearby entities can also be selected from a proximity list. | P0 | ✅ | Nearby panel |
| INT-03 | Interaction buttons disable when the target is beyond 4.8m. | P0 | ✅ | `canReach` |
| INT-04 | The player can pet their own companion. | P0 | 🟡 | Own pet is selectable in 3D; nearby list excludes it |
| INT-05 | The player can pet another player's or resident's pet. | P0 | ✅ | Pet action + screenshots |
| INT-06 | Pet owners can allow or disallow touching. | P0 | ✅ | `allowPetting` setting |
| INT-07 | A pet owner can require an explicit request and accept/decline it. | P2 | ⬜ | Only pre-set permission exists |
| INT-08 | The player can wave at another player or pet. | P0 | ✅ | Wave action |
| INT-09 | Two pets can play together using a synchronized action. | P0 | ✅ | `play` event |
| INT-10 | Paired interactions face both actors toward each other. | P1 | ✅ | Rotation alignment |
| INT-11 | One pet can participate in only one major interaction at a time. | P0 | ✅ | Lock map + remote event |
| INT-12 | A busy target returns a clear “currently sharing a moment” message. | P0 | ✅ | Selection card + toast |
| INT-13 | Interaction starts, completions and cancellations are synchronized. | P1 | 🟡 | Start and duration synchronize; explicit completion packet is absent |
| INT-14 | Interactions cancel when a participant leaves. | P1 | 🟡 | Entity cleanup and timer expiry approximate this |
| INT-15 | Repeated clicks cannot create duplicate animations or rewards. | P0 | ✅ | Lock + disabled state |
| INT-16 | Successful interactions create hearts and visible feedback. | P0 | ✅ | Heart sprites |
| INT-17 | Playing with a pet creates a memory entry. | P1 | ✅ | `addMemory()` |
| INT-18 | Group interactions support three or more participants. | P2 | ⬜ | Only pair interactions implemented |
| INT-19 | Other players cannot feed, equip or take ownership of a pet. | P0 | ✅ | No such action exists |

## 7. Chat and social discovery

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| CHAT-01 | Near-distance chat sends to nearby players and a global World channel exists. | P0 | ✅ | Server filters nearby chat by distance |
| CHAT-02 | A world channel is available separately from nearby chat. | P1 | ✅ | `World` chat tab |
| CHAT-03 | Incoming messages appear as a transient speech bubble above the speaking character. | P1 | ✅ | 3D speech bubble sprite |
| CHAT-04 | Quick phrases reduce typing burden. | P0 | ✅ | Four quick phrases |
| CHAT-05 | System messages announce joins, interactions, weather and activities. | P0 | ✅ | Chat system messages |
| CHAT-06 | Empty messages are rejected. | P0 | ✅ | Send validation |
| CHAT-07 | Messages are capped at 100 characters. | P0 | ✅ | `maxLength` + slice |
| CHAT-08 | Message spam is rate-limited. | P0 | ✅ | 800ms client rate limit |
| CHAT-09 | Sensitive-word and link filtering exists. | P1 | ⬜ | No word filter yet |
| CHAT-10 | Players can block another player's messages and world presence. | P0 | ✅ | Blocked names hide peer/pet and chat |
| CHAT-11 | A report creates a local evidence record for the course demo. | P1 | ✅ | Local history, server queue, status, appeals and moderator actions |
| CHAT-12 | Nearby players and pets appear in a social list. | P0 | ✅ | Nearby panel |
| CHAT-13 | Friend requests, direct messages and parties exist. | P2 | ⬜ | Future social layer |
| CHAT-14 | Voice chat and voice moderation exist. | P2 | ⬜ | Explicitly out of scope for the course prototype |

## 8. Shared objects, activities and world events

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| ACT-01 | A shared ball exists in the Play Garden. | P0 | ✅ | Environment ball |
| ACT-02 | Throwing the ball launches a visible arc. | P0 | ✅ | `throwBall()` |
| ACT-03 | The player's pet reacts to the fetch action. | P0 | ✅ | Fetch mode |
| ACT-04 | A timed fetch challenge can be started from the Play Garden. | P0 | ✅ | `startFetchChallenge()` |
| ACT-05 | Fetch score synchronizes between tabs. | P0 | ✅ | Two-tab smoke test |
| ACT-06 | The timer can end or stop accepting throws. | P1 | 🟡 | Timer UI ends activity locally |
| ACT-07 | Shared objects enforce hotel-style occupancy / one owner. | P1 | 🟡 | Only one activity context exists; no full object lock service |
| ACT-08 | Multiple shared toys and group activities exist. | P2 | ⬜ | One activity prototype |
| ACT-09 | A group photo activity supports poses and snapshots. | P2 | ⬜ | Photo mode captures the scene but no group pose flow |
| ACT-10 | Weather changes synchronize to every tab. | P1 | ✅ | Weather packet |
| ACT-11 | Rain and night modes include visible environment effects. | P1 | ✅ | Rain particles / fireflies |
| ACT-12 | A world event has a globally synchronized countdown. | P1 | 🟡 | Activity countdown is replicated in coarse state only |
| ACT-13 | The world can be reset to a safe demo state. | P0 | ✅ | Debug panel |
| ACT-14 | Object ownership is released on timeout/disconnect. | P1 | 🟡 | Activity/UI cleanup only |

## 9. Networking, data and persistence

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| NET-01 | Multiple browser contexts exchange presence through WebSocket, with same-origin fallback. | P0 | ✅ | `useWorldPresence.ts` + `server/world-server.mjs` |
| NET-02 | Player transform and rotation synchronize between tabs. | P0 | ✅ | Two-tab presence |
| NET-03 | Pet transform, name, appearance and owner synchronize. | P0 | ✅ | Pet presence payload |
| NET-04 | Pet and player action states synchronize. | P1 | 🟡 | Pet/player actions partially mirrored |
| NET-05 | Interaction events synchronize to interested clients after server validation. | P0 | ✅ | Proximity check + interaction packet |
| NET-06 | Weather synchronizes to all clients. | P1 | ✅ | Weather packet |
| NET-07 | Activity score synchronizes to all clients. | P1 | ✅ | Activity packet |
| NET-08 | Late join sees world metadata and nearby current state. | P0 | ✅ | Initial snapshot + first-presence interest sync |
| NET-09 | Disconnected clients are pruned. | P0 | ✅ | 1.8s stale timeout |
| NET-10 | Reconnect restores a stable identity. | P1 | ✅ | Persisted guest/account session ID; `smoke:session` |
| NET-11 | A server owns movement and interaction decisions. | P2 | 🟡 | Static/dynamic collision, speed, zone and vertical envelopes validated; replayable command simulation remains future work |
| NET-12 | A spatial index supports large player counts. | P2 | ✅ | Zone sets + 42m radius buckets; exact distance filtering; 192-client synthetic run passed |
| NET-13 | Interest management limits replicated entities to nearby players/pets. | P2 | ✅ | Same zone or 42m proximity set |
| NET-14 | World sharding and seamless handoff are supported. | P2 | ⬜ | Documented future work |
| NET-15 | Requests are idempotent and protected against replay. | P2 | ⬜ | No server authority |
| NET-16 | Pet care/social state is persisted across world sessions. | P1 | 🟡 | Home state persists; some world outcomes are local only |
| NET-17 | FPS and peer counts are exposed for debugging. | P0 | ✅ | HUD and debug console |
| NET-18 | Network errors and reconnect states have a UI. | P1 | ✅ | Exponential backoff + `Retry` / fallback status |

## 10. UI and onboarding

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| UI-01 | A world-entry screen explains the single shared world concept. | P0 | ✅ | Entry screen |
| UI-02 | The player chooses a nickname before entering. | P0 | ✅ | Nickname field |
| UI-03 | Home pet appearance is previewed before entering. | P0 | ✅ | PetCanvas on entry |
| UI-04 | HUD shows current zone, weather, online count and FPS. | P0 | ✅ | Header/HUD |
| UI-05 | HUD provides map, chat, photo, help and debug controls. | P0 | ✅ | Top toolbar |
| UI-06 | A selected-target card explains distance and available actions. | P0 | ✅ | Selection panel |
| UI-07 | Nearby entities are discoverable in a list. | P0 | ✅ | Nearby panel |
| UI-08 | Chat has tabs, quick phrases, timestamps and block controls. | P0 | ✅ | Chat panel |
| UI-09 | Activity status and countdown are visible. | P1 | ✅ | Activity panel |
| UI-10 | Photo mode hides HUD clutter and exports a PNG. | P1 | ✅ | `capture()` + download |
| UI-11 | Help explains controls, pet permissions and two-tab testing. | P0 | ✅ | Help panel |
| UI-12 | Debug tools support travel, weather, recall and reset. | P0 | ✅ | World console |
| UI-13 | Mobile movement and map/chat controls exist. | P1 | ✅ | Touch D-pad |
| UI-14 | All controls have keyboard focus and screen-reader labels. | P1 | 🟡 | Many labels exist; full audit pending |
| UI-15 | Localisation and text scaling are supported. | P2 | ⬜ | English-only prototype |
| UI-16 | Persistent connection-error and reconnect screens exist. | P1 | ⬜ | No reconnect flow yet |
| UI-17 | In-world onboarding teaches movement, camera, map and social interaction one step at a time. | P0 | ✅ | Progressive controls tour + `smoke:coach` |

## 11. Safety and moderation

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| SAFE-01 | Players can toggle whether others may pet their companion. | P0 | ✅ | Help panel |
| SAFE-02 | Blocking hides the other player's chat and 3D presence on the local client. | P0 | ✅ | `setBlockedNames()` |
| SAFE-03 | Blocking survives a page reload. | P1 | ✅ | `localStorage` |
| SAFE-04 | A local report action exists for the course demo. | P1 | ✅ | Report message |
| SAFE-05 | Chat has a profanity/link filter. | P1 | ⬜ | Rate/length only |
| SAFE-06 | Reserved spawn protection prevents trapping new players. | P1 | ⬜ | Distributed spawns help, but no timed protection |
| SAFE-07 | An admin can mute, kick or ban a persistent public-world user. | P2 | ✅ | Moderator queue, sanction history, mute/kick/ban and revoke; `smoke:moderation` |
| SAFE-08 | Player names and pet names are filtered before display. | P2 | ⬜ | Local names only |
| SAFE-09 | No external personal data is collected by the prototype. | P0 | ✅ | Browser-local storage only |
| SAFE-10 | Third-party 3D assets retain license/credit records. | P0 | ✅ | Existing model credits retained |

## 12. Performance, QA and reliability

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| QA-01 | TypeScript production build passes. | P0 | ✅ | `npm run build` |
| QA-02 | Browser console produces no runtime errors on entry/world load. | P0 | ✅ | `world-smoke.mjs` |
| QA-03 | Two tabs join the same world and online count updates. | P0 | ✅ | Automated smoke test |
| QA-04 | Two tabs exchange world chat. | P0 | ✅ | Automated smoke test |
| QA-05 | Weather changes propagate to the second tab. | P1 | ✅ | Automated smoke test |
| QA-06 | Petting a nearby companion produces synchronized feedback. | P0 | ✅ | Automated smoke test |
| QA-07 | Fetch score propagates to the second tab. | P1 | ✅ | Automated smoke test |
| QA-08 | A multi-client interest-management stress test is automated. | P1 | ✅ | `smoke:load` runs 24 clients across 3 distant groups |
| QA-09 | A frame-rate target is defined for target hardware. | P1 | 🟡 | FPS is measured; no formal threshold |
| QA-10 | Automated pet path, collision and clipping regression tests exist. | P2 | ⬜ | No navigation mesh yet |
| QA-11 | A reconnect and disconnected-player cleanup test exists. | P1 | 🟡 | Presence cleanup is automatic; no reconnect identity |
| QA-12 | The world remains stable for a continuous 10-minute demo. | P0 | 🟡 | Short automated sessions pass; 10-minute soak pending |
| QA-13 | Collected test screenshots and results are checked into the repo. | P0 | ✅ | `docs/screenshots` |
| QA-14 | A known-limitations and future-scaling report is included. | P0 | ✅ | README, this document |
| QA-15 | The renderer reduces post-processing quality when FPS remains below the target. | P1 | ✅ | Visible-tab adaptive quality |
| QA-16 | The smoke test explicitly selects and pets another tab's pet. | P0 | ✅ | Remote pet Playwright assertion |
| QA-17 | Asset validation fails when a GLB lacks a Skin, source `.blend`, required clip or material. | P0 | ✅ | `validate-world-assets.mjs` |
| QA-18 | The browser test verifies Walk, Pet and Speak animation states activate. | P0 | ✅ | Extended Playwright smoke test |
| QA-19 | Blender generation scripts are versioned and reproducible. | P0 | ✅ | `scripts/blender` + `npm run assets:build` |
| QA-20 | Asset validation reports triangle counts and enforces project budgets. | P1 | ✅ | Player ≤35k / pet ≤25k targets |

## 13. Course deliverables

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| CRS-01 | Repository is renamed to `virtual-pet`. | P0 | ✅ | GitHub repository |
| CRS-02 | README explains setup, controls and the two-tab demo. | P0 | ✅ | `README.md` |
| CRS-03 | Requirement matrix is maintained in the repository. | P0 | ✅ | This document |
| CRS-04 | Architecture note explains the prototype boundaries. | P0 | ✅ | `docs/ARCHITECTURE.md` |
| CRS-05 | A 5–10 minute demo script exists. | P0 | ✅ | `docs/DEMO.md` |
| CRS-06 | Screenshots or videos provide visual evidence. | P0 | ✅ | `docs/screenshots` |
| CRS-07 | Final report PDF is produced. | P0 | ⬜ | Outside this repository change |
| CRS-08 | Final presentation video is produced. | P0 | ⬜ | Outside this repository change |

## 14. v5 iteration acceptance

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| IT-01 | Home Fullness, Energy, Mood and Sleeping state are carried into the shared world. | P0 | ✅ | `derivePetWellbeing()` + `petWellbeing` prop |
| IT-02 | Low care state blocks active play/fetch while gentle petting remains available. | P0 | ✅ | World interaction guards and readiness UI |
| IT-03 | Play and fetch in the world consume Home Energy. | P0 | ✅ | `World.tsx` updates shared AppState |
| IT-04 | Pet color, body size and 3D accessory match the saved Home appearance. | P0 | ✅ | Tinted GLB + 3D accessory + scale mapping |
| IT-05 | The playable world contains 27 zones and is approximately 168m across. | P0 | ✅ | `WORLD_BOUNDS = 84`, 27 `WORLD_ZONES` |
| IT-06 | Festival Green, Lavender Farm, Sunrise Terrace and Crystal Falls have distinct 3D content. | P0 | ✅ | New authored zone sets in `worldBuilders.ts` |
| IT-07 | Discovered zones persist as Field Notes across page reloads. | P0 | ✅ | `useWorldDiscovery.ts` + localStorage |
| IT-08 | Map and Home display discovered-zone progress and the next blank page. | P0 | ✅ | Field Notes panel in Home and WorldMap |
| IT-09 | WebSocket is the primary multiplayer transport with automatic browser fallback. | P0 | ✅ | `server/world-server.mjs` + `useWorldPresence.ts` |
| IT-10 | Late joiners receive world metadata and nearby peer state. | P0 | ✅ | `snapshot`, `world-meta`, first presence sync |
| IT-11 | Presence fan-out uses area/distance interest management. | P0 | ✅ | Same zone or 42m; `leave` when outside |
| IT-12 | A 24-client load test verifies global population and local visibility. | P0 | ✅ | `npm run smoke:load` |
| IT-13 | WebSocket reconnect uses exponential backoff and visible state. | P1 | ✅ | 650ms → 15s capped retry, `reconnecting` UI |
| IT-14 | Server validates message size, rate, position bounds and interaction distance. | P0 | ✅ | `normalizePresence`, proximity checks, rate limiter |
| IT-15 | Static world geometry is batched by material to reduce draw calls. | P0 | ✅ | `mergeStaticWorldGeometry()` |
| IT-16 | Skinned GLB assets load only near the local player, with fallback retained. | P0 | ✅ | 24m asset LOD gate |
| IT-17 | Labels, roadside signs and particles are distance/budget limited. | P1 | ✅ | Label culling + 120 sprite cap |
| IT-18 | A procedural meadow ambience starts only after a user gesture and can be muted. | P1 | ✅ | `worldAudio.ts` + HUD volume control |
| IT-19 | The world route is split from the Home initial bundle. | P1 | ✅ | React lazy route + Vite chunk output |
| IT-20 | Automated Playwright test covers Home feed → World wellness → Walk/Pet/Speak. | P0 | ✅ | `npm run smoke:world` |


## 15. First-person and rich actions

| ID | Requirement | Priority | Status | Evidence / note |
|---|---|---|---|---|
| FP-01 | The world opens in an eye-level first-person view rather than a top-down third-person view. | P0 | ✅ | Camera at player eye height, default `viewMode: first` |
| FP-02 | Clicking the world captures the mouse for look; drag-to-look remains available as a fallback. | P0 | ✅ | Pointer Lock + pointer-drag fallback |
| FP-03 | Walking and running produce camera bob, lateral sway and a sprint FOV change. | P0 | ✅ | `updateCamera()` |
| FP-04 | The local body is hidden in first person while remote players still see the full skinned avatar. | P0 | ✅ | `applyViewMode()` + remote presence |
| FP-05 | First-person hands, sleeves and gesture poses are visible and react to movement and emotes. | P0 | ✅ | `FirstPersonView` |
| FP-06 | The companion follows in the forward-right view and remains readable while walking in first person. | P0 | ✅ | First-person heel offset + near-camera clearance |
| FP-07 | Players may switch to third person with V without losing movement or multiplayer state. | P1 | ✅ | `setViewMode()` + HUD button |
| FP-08 | Players can trigger Wave, Cheer, Dance, Point, Throw and pet tricks from an action panel and keyboard shortcuts. | P0 | ✅ | `EmotePanel`, Digits 1–6 |
| FP-09 | Player Dance/Cheer/Point/Throw and pet Dance/Beg/Spin are real Blender clips in GLB assets. | P0 | ✅ | 14 player / 12 pet clips validated |
| FP-10 | Emotes replicate to nearby players and their pets through the shared world transport. | P0 | ✅ | Presence action sync + `smoke:ws` Point/Throw/Trick/Dance assertions |


## Course MVP boundary

The course demo is intentionally **not** a production MMO. It demonstrates:

1. one logical public world;
2. WebSocket multiplayer with a same-origin fallback;
3. a complete 3D social hub with twenty named zones;
4. player and pet presence;
5. cross-player/pet interactions with permissions and locks;
6. world chat and nearby discovery;
7. a data-driven map with POIs and waypoint travel;
8. weather and activity state;
9. a reusable visual smoke test.

The biggest missing production systems are full dynamic-body server authority, transparent sharding, staffed moderation operations, managed database failover evidence, real-device thermal/memory proof, hand-authored hero assets and retained long-duration load testing. Static movement authority, spatial interest indexing, persistent identity, reports and navigation-grid routing are implemented.
