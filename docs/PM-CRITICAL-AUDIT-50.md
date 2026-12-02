# Critical Product Audit: 50 Release Gates

Assessment date: 2026-11-25

Product verdict: **not public-launch ready**. This is a credible course vertical slice with a working care-to-world loop and an implemented account/cloud-save/moderation foundation, but it is not yet a trustworthy public game service. The most serious blockers are missing public hosting, managed database failover evidence, real-device thermal/memory proof, full dynamic-body authority, and generated low-poly assets that still read as procedural at close range.

The gates below are deliberately strict. A gate is closed only when the acceptance statement is observable in a build, test, or production run. Existing functionality is credited, but no item is treated as complete merely because code exists.

## Current Iteration

- QA-024 and QA-032 are materially advanced by independent tangent-space micro-normal maps for fur, fabric, skin, leather, grass, path, stone, wood, and bark.
- QA-026 is partially advanced by rejecting character GLBs that lack UV coordinates.
- QA-046 is implemented through email magic links and optional GitHub OAuth; the product does not create or store passwords.
- QA-047 and QA-048 are implemented locally: HttpOnly sessions, CSRF checks, signed short-lived WebSocket tickets, versioned cloud saves, conflict detection, export, deletion, and account/session revocation have automated coverage. Operator configuration for public email/OAuth/TLS and managed Postgres remains open.
- QA-005 is implemented by a persisted four-step Home path: feed, enter the meadow, discover a field note, and complete one social action.
- QA-007 is implemented for local saves: versioned JSON export, validated import, cross-tab synchronization, and permanent deletion.
- QA-045 is implemented for guest names: official/staff aliases are rejected in the client and neutralized again by the server.
- QA-043 is implemented locally: reports enter a moderator queue with appeals, action history, mute/kick/ban enforcement, revocation and 180-day cleanup. Staffing and published policy remain operational work.
- QA-049 is implemented for static and dynamic actor authority: generated collider/surface data, speed and teleport envelopes, dynamic separation, vertical jump caps, unknown-zone rejection, collision correction, prediction reconciliation and automated tests are in place. Moving-prop physics and replay authority remain open.
- QA-054 and QA-055 are materially advanced by a Metal desktop baseline and a repeatable performance-budget lane.

## 50 Release Gates

| ID | Priority | Requirement | Current verdict | Acceptance |
|---|---|---|---|---|
| QA-001 | P0 | A player can reach a public URL without running a local command. | Open. No verifiable public staging URL is documented in the repository. | Static client and persistent WebSocket service are reachable from a fresh browser on a documented staging domain. |
| QA-002 | P0 | The first screen explains the game in one sentence and shows the primary action above the fold. | Partial. The world entry screen explains the concept, but the product still opens on a room-care app. | A new player can state the care-to-world loop after reading the first viewport for ten seconds. |
| QA-003 | P0 | Guest play is explicit about identity, saving, and privacy. | Implemented in this pass. Entry copy now says no account or password is required and that state stays in this browser. | Copy is visible before entry and confirmed in Help. |
| QA-004 | P0 | Desktop and mobile controls are taught in context rather than through hidden documentation. | Implemented. A progressive in-world tour introduces movement, camera, map, and social interaction with action-completion and dismiss controls. | First movement, camera, interaction, and map actions each receive one dismissible prompt. |
| QA-005 | P0 | A first-session goal chain exists and survives interruption. | Implemented. Home shows four persisted objectives and the completed guide disappears. | `smoke:onboarding` completes all four steps and confirms persistence. |
| QA-006 | P1 | Loading communicates asset progress and expected wait. | Partial. There is an opening overlay, but no asset-level progress or recoverable timeout. | Loading shows model/network phases, retry action, and a useful failure reason. |
| QA-007 | P1 | Saves support export, import, and deletion. | Implemented for local saves. Export is versioned, import is sanitized and migrated, tabs synchronize, and deletion resets local data. | `smoke:save` covers export, import, invalid-version rejection, cross-tab sync and deletion. |
| QA-008 | P1 | Recoverable failures return the player to the same task. | Partial. Reconnect handling exists, but overlay and task restoration are incomplete. | A socket or asset failure preserves zone, selection, camera mode, and active challenge after retry. |
| QA-009 | P0 | The care loop has legible short-term and long-term consequences. | Partial. Fullness and energy affect the world, but the player receives limited predictive feedback. | Every care action shows immediate gain plus the next meaningful consequence before the player commits. |
| QA-010 | P1 | Pet state evolves with time and creates a reason to return. | Implemented. A capped seven-day offline simulation reduces fullness, recovers sleeping energy, and never applies loss-aversion streak penalties. | `check:pet-time` verifies decay, sleep recovery, visit days and old-save defaults. |
| QA-011 | P1 | There is a first-week retention arc. | Implemented. Home shows non-punitive visit-day milestones and permanent First hello, Three-visit ribbon and Week-one medal keepsakes; the state is included in cloud saves. | Milestones and keepsakes persist across refresh and cloud restart; `check:pet-time` covers visit-day counting. |
| QA-012 | P1 | Pet progression changes play, not only numbers. | Partial. Personality values affect behavior, but progression is not presented as a player journey. | Unlocks add at least three behavior variants, two interaction options, and visible mastery feedback. |
| QA-013 | P1 | The fetch challenge has a complete loop and readable win condition. | Partial. It is a shared score and timer, but lacks a strong start, finish, and reward presentation. | Player sees objective, attempts, score, completion state, personal contribution, and reward. |
| QA-014 | P1 | Failure states are fair and explain recovery. | Partial. Hunger and energy block actions, but failure copy is mostly toast-based. | Blocked actions explain cause, next step, and shortcut back to Care in one persistent surface. |
| QA-015 | P2 | There is a lightweight economy with bounded sources and sinks. | Open. | Treats, cosmetics, or keepsakes have documented faucets, sinks, caps, and anti-duplication tests. |
| QA-016 | P2 | Daily and weekly goals avoid dark-pattern pressure. | Open. | Goals are optional, never expire without warning, and have no loss-aversion streak punishment. |
| QA-017 | P1 | A typical session has an intentional start, middle, and exit. | Partial. The world supports exploration, but there is no authored "one more thing" or graceful finish. | A 10-15 minute session ends with a clear summary and a recommended next action. |
| QA-018 | P1 | Tutorial progress is resumable and skippable. | Implemented for the world controls tour. Progress persists locally, Help can replay or resume it, and skipping does not change pet data. | Players can skip, resume, and replay onboarding without resetting pet data. |
| QA-019 | P0 | Player silhouettes are distinct at gameplay distance. | Partial. Three variants exist, but generated proportions remain similar. | Blind review identifies all three variants from fixed 8 m silhouette captures. |
| QA-020 | P1 | Faces support expressive blending rather than object swaps. | Open. There are eye and jaw bones, but no authored facial shape set. | Blink, brow, smile, mouth corner, and jaw controls blend without popping in Speak and Pet clips. |
| QA-021 | P1 | Hands and feet articulate in social and locomotion poses. | Partial. Finger, thumb, and toe chains now exist, but authored pose quality is still limited. | Wave, point, throw, run, and landing show readable finger separation and toe-off. |
| QA-022 | P1 | Shoulder and elbow deformation survives extreme elevation. | Partial. The rig is improved, but generated weights still need pose-specific proofs. | Fixed captures at 30, 60, and 90 degrees show no collapse, seam, or candy-wrapper twist. |
| QA-023 | P1 | Hip and knee bends preserve volume. | Partial. The rig deforms, but sit and deep run poses remain procedural-looking. | Sit, kneel, run, and turn captures pass silhouette and clipping review. |
| QA-024 | P0 | Fur, fabric, skin, and leather have visible close-range microdetail. | Implemented in this pass. Runtime tangent-space normal maps now cover the main character materials. | Character smoke requires at least 60 percent material coverage, and close-ups show non-uniform micrograin without shimmer. |
| QA-025 | P1 | Authored PBR channels replace single-color generated materials. | Open. Micro-normals help, but color, roughness, AO, and material masks remain largely procedural. | Each hero outfit and species has an authored or deliberately generated PBR set with documented texel density. |
| QA-026 | P1 | Every textured primitive has valid UVs and a texel-density budget. | Partial. Asset validation now rejects missing TEXCOORD_0, but density is not measured. | Validator reports UV coverage and fails below the agreed density threshold for hero assets. |
| QA-027 | P1 | Pet fur silhouette is more than a smooth fused shell. | Open. Surface normals improve shading, but silhouette remains smooth. | Fur tufts, cheek volume, and tail breakup create species-specific silhouettes at close and medium range. |
| QA-028 | P1 | Eyes and noses have believable material depth. | Partial. Separate eye meshes exist, but highlights and wetness read as flat. | Cornea highlight, wet roughness, eyelid contact, and nose specular pass close-up review. |
| QA-029 | P2 | Hair and clothing have bounded secondary motion. | Open. | Hair tips, cuffs, scarf, and jacket hems react to acceleration with a documented performance cap. |
| QA-030 | P0 | Character LODs and impostors meet documented budgets. | Open. Only one mesh detail level exists. | LOD0/1/2 are authored or generated, selected by distance, and measured in browser traces. |
| QA-031 | P1 | Ground albedo and normal detail do not reveal obvious tiling. | Partial. Existing macro variation helps, but large lawns still repeat. | Fixed routes show no visible repeat seam; macro variation and decals break the 24x texture rhythm. |
| QA-032 | P0 | Close ground surfaces have independent micro-normal and roughness detail. | Implemented in this pass. Grass, path, stone, wood, and bark now receive separate micro-normal maps. | Fixed close-up captures show fine relief while retaining stable performance and no moire at distance. |
| QA-033 | P1 | Path edges blend into grass with wear, mud, and scattered aggregate. | Open. Paths have hard ribbon boundaries. | At least three authored edge treatments and decals are visible on every hero route. |
| QA-034 | P1 | Vegetation cards avoid black spikes and paper-cut artifacts. | Partial. Existing wind and alpha fixes help, but card shading remains simple. | Day, sunset, rain, and night captures show soft edge color and stable alpha-to-coverage. |
| QA-035 | P1 | Props read as designed objects rather than stacked primitives. | Open. Benches, lamps, signs, and buildings remain box-heavy. | Hero-zone props include trim, joints, fasteners, wear, and convincing top/side silhouettes. |
| QA-036 | P1 | Hero landmarks have authored close-range detail. | Open. Landmarks are readable at distance but thin at close range. | Fountain, map board, stage, dock, and gates pass a close-up detail check. |
| QA-037 | P1 | Water, banks, and shoreline props share a coherent depth model. | Open. | Foam, submerged geometry, refraction approximation, and bank transitions work across all water bodies. |
| QA-038 | P1 | Lighting preserves character and material separation in every weather preset. | Partial. Key/fill tuning exists, but ground and character detail can merge. | Fixed camera tests pass contrast thresholds for skin, shirt, fur, path, and foliage in four weather modes. |
| QA-039 | P1 | Signage and labels prioritize navigation without occluding subjects. | Partial. Labels exist, but screen-space collision handling is incomplete. | Labels fade or offset near the reticle, characters, and interaction panels. |
| QA-040 | P1 | Collision and grounding are believable on all visible surfaces. | Partial. Static/dynamic clearance, raised bridge/dock/platform contact, step limits and group grounding are tested; deformable foot IK and authored slopes remain incomplete. | Feet and paws maintain contact on flats, slopes, seats, dock transitions and raised platforms. |
| QA-041 | P1 | Residents have schedules, routines, and context reactions. | Partial. Deterministic residents exist, but schedules and conversations are limited. | At least four time-of-day routines and three player-reactive states are observable. |
| QA-042 | P1 | Social interaction vocabulary expands beyond Pet, Play, and Wave. | Partial. Enough exists for a demo, not for repeated play. | Treat share, photo pose, follow invitation, and pet introduction have permission and cooldown rules. |
| QA-043 | P0 | Reports reach a server-side moderation workflow. | Implemented locally. `smoke:moderation` covers moderator-only queue access, appeal, mute, ban, revoke and resolution. | Moderator queue contains evidence, status, action history, mute/kick/ban controls, and audit retention. |
| QA-044 | P0 | Safety controls are visible before abuse occurs. | Partial. Blocking and pet permissions exist inside social UI. | Onboarding and nearby cards expose hide, block, report, and interaction permissions. |
| QA-045 | P1 | Guest nicknames cannot impersonate trusted staff or other players. | Implemented for official/staff aliases. Client validation and server normalization both reject protected names. Account badges remain future work for authenticated identity. | `smoke:movement` verifies a reserved name becomes Guest on the server. |
| QA-046 | P0 | Password policy avoids preventable credential risk. | Implemented. Email magic links and GitHub OAuth are available; no custom password UI or password storage exists. | Product rejects custom password UI unless a reviewed identity threat model is approved. |
| QA-047 | P0 | Authenticated WebSocket sessions use short-lived server-verified tickets. | Implemented and tested. Signed-in presence is bound to an account session; logout revokes the live socket. | OAuth/email login issues an HTTP-only cookie and signed short-lived world ticket; server verifies every connection. |
| QA-048 | P1 | Signed-in saves are cross-device, exportable, and deletable. | Implemented with file and Postgres adapters; cloud-save revisions, conflict rejection, restart persistence, export and account deletion are tested. | Managed storage is canonical, backed up, exportable, and deletable with operator evidence. |
| QA-049 | P0 | Movement and interactions are server-bounded. | Implemented for static and dynamic actor authority. Server speed/zone/static-collision checks, dynamic separation, vertical jump envelopes, client correction and prediction smoothing are tested; full replayable command simulation remains future work. | `smoke:movement` verifies clamping, static/dynamic correction, vertical limits, legal zone travel and telemetry. |
| QA-050 | P0 | Production release has measurable performance, observability, and rollback. | Open. CI exists, but real-device budgets, external alerts, and public run status are not verified. | Desktop/mobile traces, error alerts, uptime checks, feature flags, and one-click rollback are documented and tested. |

## How Players Play Today

1. Open the Home route and care for the companion with food, rest, and customization.
2. Open Shared meadow as a guest, or sign in from Settings with email/GitHub and continue with a cloud save.
3. Move with WASD or the mobile pad, run with Shift, look with the pointer, and toggle camera mode with V.
4. Follow the companion, discover zones, use the map, and perform social actions near other players and pets.
5. Return Home to feed or rest when the companion is too hungry or tired for active play.

There is no room code and no hosted public service yet. For a local demo, run `npm run dev:world`. In local auth mode the Settings page returns a development magic link. The browser fallback keeps guest play usable when the WebSocket server is unavailable.

## Identity And Password Management

The current foundation intentionally has no passwords. A browser-generated session UUID remains the guest multiplayer identifier; it is not an account. Signed-in users use an HTTP-only, same-site session cookie, a signed short-lived WebSocket ticket, server-derived account identity, and a versioned cloud save. The adapter supports an atomic file store for single-process staging and Postgres for managed persistence. Public email/OAuth/TLS configuration, backups, moderation, parental controls and support still require operator and legal review.

The product should not add a custom password form without a full security review. If first-party passwords ever become unavoidable, the minimum policy is Argon2id hashing with unique salts, rate limiting, breach-password rejection, email verification, secure reset tokens, session revocation, MFA/passkey support, and a strict prohibition on password logging or reversible storage.

## Next Ten Gates

1. QA-001: publish a staging URL.
2. QA-001/047: configure and verify public email/OAuth/TLS and signed WebSocket tickets.
3. QA-049: bound movement and interactions on the server.
4. QA-005: add a resumable first-session goal chain.
5. QA-031/032: finish close-ground detail and de-tiling.
6. QA-024/025: move from runtime micro-normals to authored hero PBR sets.
7. QA-040: add foot IK and surface contact.
8. QA-043/044: make moderation and safety operational.
9. QA-050: establish real-device performance and release telemetry.
10. QA-030: add character LODs before increasing concurrent avatar detail.
