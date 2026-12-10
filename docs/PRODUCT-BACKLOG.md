# Product Manager Pain-Point Backlog

This backlog treats the project as a player-facing product, not as a feature checklist. Each item describes a visible or operational problem, the user impact, and the next measurable increment. Priority reflects the current course-to-beta stage: P0 blocks credible visual or interaction quality, P1 materially weakens the experience, and P2 is important later scale or operations work.

Status as of the current revision:

- Fixed in earlier passes: PM-001, PM-002, PM-005, and PM-007.
- Fixed in the rig, surface-detail, engineering, onboarding, and performance passes: PM-014, PM-023, PM-024, PM-029, PM-039, PM-052, and PM-055.
- Open: all remaining items not listed as fixed above.
- The next implementation sequence should follow severity and dependency order, not row order alone.

## World Visual Coherence

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-001 | P0 | Willow Creek had tall exposed trunks with only sparse leaf cards. | Trees looked like floating poles and broke the scene's physical credibility. | Fixed: four willows now have five overlapping canopy cores, hanging fronds, at least 410 foliage cards, and zero audited trunk-to-canopy gaps. |
| PM-002 | P0 | A remote player could clip into the first-person camera, producing a giant partial face and torso. | The view became obstructed and visually broken during social approaches. | Fixed: remote players inside 1.55 m are hidden in first person; the smoke test now requires zero near-camera occluders. |
| PM-003 | P0 | Leaf cards often read as black spikes or detached paper fragments at middle distance. | Foliage still looks noisy rather than soft or natural. | Add normal/roughness variation, reduced card edge contrast, and a distance blend to denser crown impostors; capture day, sunset, rain, and night comparisons. |
| PM-004 | P1 | Broadleaf crowns repeat similar rounded silhouettes across most zones. | The world feels procedurally stamped instead of authored. | Introduce at least four crown archetypes with distinct aspect ratio, branch rhythm, leaf density, and seasonal palette. |
| PM-005 | P0 | Rain presented as visible square sprites rather than coherent streaks or droplets. | Weather felt like a debug effect and immediately reduced immersion. | Fixed: square points now use a named rain-streak texture and ring-shaped splash texture. Dedicated rain capture is required; velocity variation remains available for a later polish pass. |
| PM-006 | P1 | Water surfaces, banks, and shoreline props do not share a believable depth model. | Ponds and creeks look painted onto the ground and can read as holes. | Add layered shallow/deep color, shoreline foam, submerged stones, refraction approximation, and consistent edge meshes. |
| PM-007 | P0 | The plaza fountain used a uniform translucent column and a floating top orb. | The main landmark looked like a placeholder rather than flowing water. | Fixed: the floating orb is removed; the fountain now uses a tapered water column, ten merged arc jets, and water-impact rings. |
| PM-008 | P1 | Ground textures repeat visibly across large lawns and paths. | Movement exposes tiling and makes the terrain feel synthetic. | Add macro color variation, decal clusters, path-edge wear, and distance-based texture blends. |
| PM-009 | P1 | Several buildings and market props are recognizable box assemblies. | Close-range exploration reveals construction rather than architecture. | Partial: hero-zone buildings, pavilion roofs, 21 landmark signs, Market Lane stalls and the Little Stage now have layered trim, fixtures and grounding checks. Remaining work is authored modular kits for secondary buildings and photo-corner props; see `docs/QUALITY-AUDIT.md`. |
| PM-010 | P1 | Prop scale and material language vary between zones. | The world lacks a consistent visual rule set. | Define a world scale sheet and a shared material palette, then audit benches, lamps, signs, fences, and buildings against it. |
| PM-011 | P2 | Fog and distant hills hide the horizon but also flatten depth cues. | Far views can look like a backdrop card rather than a continuous landscape. | Partial: the distant ring now uses irregular ridge meshes, vertex-color directional shading and integrated snow instead of repeated plain cones. Remaining work is distance-dependent atmospheric contrast. |
| PM-012 | P1 | Golden-hour lighting is attractive but often washes character and foliage detail together. | Players lose pose readability and material definition. | Tune per-weather key/fill ratios, add subtle ground bounce, and verify character separation in fixed camera shots. |

## Character And Creature Quality

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-013 | P1 | The player rig has 45 bones and remains below the hero target. | Shoulders and torso still need more authored correction at extreme poses. | Expand toward the 55-85 bone target while preserving the existing clip contract. |
| PM-014 | P1 | Fixed: hands now have two-segment finger and thumb chains. | Gesture clips can pose individual digits instead of a rigid mitten. | Keep finger naming, animation, and deformation checks in asset validation. |
| PM-015 | P1 | Feet now have toe chains, but foot roll and contact constraints are incomplete. | Walk and run still rely on procedural grounding rather than authored toe-off. | Add foot roll and contact constraints; validate foot sliding in fixed-camera walk captures. |
| PM-016 | P1 | Shoulder and elbow deformation still shows rigid capsule behavior at extreme poses. | Raised arms and wave poses look disconnected or rubbery. | Improve shoulder topology and weights, add clavicle motion, and test 30, 60, and 90 degree arm elevations. |
| PM-017 | P1 | Hip and knee deformation lacks natural bend volume. | Sitting, running, and turning reveal a segmented mannequin. | Add hip/knee helper bones or corrective shape keys, improve weight falloff, and test deep knee bends. |
| PM-018 | P2 | Faces use object-level expressions rather than a facial rig. | Emotional reactions are limited and cannot blend smoothly. | Add blink, brow, smile, jaw, and mouth-corner shape keys with additive expression controls. |
| PM-019 | P2 | Hair and clothing have no secondary motion. | Walking and turning feel weightless. | Add spring-driven hair tips, cuffs, scarf ends, and jacket hems with bounded simulation cost. |
| PM-020 | P0 | First-person arms can read as separate props entering from the screen edge. | The player's body lacks a continuous physical presence. | Build shared shoulder/chest anchor targets, match skin and sleeve materials, and verify arm placement across look pitch and FOV changes. |
| PM-021 | P1 | Four 43-bone world-pet rigs remain available, while the default World now uses the Home-matched species model and procedural action layer. | Visual identity is consistent, but skeletal interaction depth is limited. | Retarget per-species skeletal clips onto the shared Home silhouettes without changing visual identity. |
| PM-022 | P1 | Pet paws now have three toes per foot, but contact compression remains procedural. | Pouncing, shaking, and sniffing still lack full weight transfer. | Add paw-contact poses for idle, walk, run, play, and pet reactions. |
| PM-023 | P1 | Fixed: pets now expose multiple spine and neck controls. | Head tilts and sniffing can form smoother curves. | Keep profile and top-down action silhouette checks in the visual suite. |
| PM-024 | P1 | Fixed: tails now use five segments with phase-delayed motion. | Tail follow-through has enough controls for natural motion. | Preserve the compact curve and test speed-dependent stiffness at runtime. |
| PM-025 | P1 | Ears and facial appendages rely on direct rotation without inertia. | Quick turns make ears look painted onto the head. | Add spring-damped ear and cheek motion tied to acceleration, landing, and head-turn velocity. |
| PM-026 | P0 | There is no foot IK or surface adaptation. | Paws and shoes can hover, penetrate slopes, or slide on benches. | Partial: actor footprints now include the animated body silhouette, a `0.08m` static/dynamic skin and a continuous movement gate (`smoke:clearance`). Remaining work is two-bone leg IK, toe locking, pelvis adjustment and contact tests on slopes and seats. |

## Behavior, Animation, And Social Interaction

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-027 | P0 | Pet movement now uses an A* navigation grid, separation and collision-aware replanning. | Pets avoid long-distance obstacle traps and recover when a path is blocked. | Polygon NavMesh, stair/slope authoring and full foot IK remain future work. |
| PM-028 | P0 | A pet farther than 7.5 m teleports to its owner. | The companion appears to disappear and pop into existence. | Replace teleporting with catch-up speed, safe recall, and a last-resort fade only outside camera view. |
| PM-029 | P1 | Fixed: the first-person pet keeps a forward-right formation and hides inside 3.2m while catching up. | It no longer passes through the camera or blocks lower-right interactions. | Preserve the visibility and formation checks in world smoke. |
| PM-030 | P1 | Ambient residents have no schedule or state transitions. | The world feels populated by mannequins rather than residents. | Add deterministic time-of-day schedules with walk, work, chat, sit, and leave states. |
| PM-031 | P1 | Ambient resident poses are static once generated. | Nearby NPCs never respond to the player or each other. | Add gaze, greeting, conversation, and personal-space reactions using local deterministic state machines. |
| PM-032 | P1 | Pets do not autonomously interact with each other. | Multiplayer pet presence creates visual quantity but little emergent play. | Add sniff, chase, greeting, and mirrored-play behaviors with permission and cooldown rules. |
| PM-033 | P1 | Pet micro-actions are time-random rather than context-aware. | A pet may sniff or shake while sitting in water or beside a wall. | Gate actions by zone, surface, nearby entities, owner action, and collision clearance. |
| PM-034 | P1 | Pet, Play, Wave, and fetch cover a narrow interaction vocabulary. | Social play becomes repetitive quickly. | Add context actions such as treat sharing, photo pose, follow invitation, and pet-to-pet introduction. |
| PM-035 | P1 | Interaction locks explain conflict but not who is interacting or for how long. | Players may repeatedly click unavailable actions without understanding why. | Show the active interaction owner and remaining lock time, with a local cooldown indicator. |
| PM-036 | P1 | Fetch challenge is a short score loop without spatial or social variation. | The shared activity loses novelty after one attempt. | Add throw arcs, target zones, assists, pet-specific behavior, and rotating challenge modifiers. |
| PM-037 | P2 | There are no low-frequency ambient events. | The world has no memorable surprises between authored interactions. | Add deterministic random events such as birds landing, fireflies gathering, petals drifting, or a resident announcement. |
| PM-038 | P1 | Multiple speech bubbles and labels can overlap in crowded scenes. | Conversation becomes unreadable and occludes 3D subjects. | Add screen-space decluttering, priority, fade timing, and maximum concurrent bubble counts. |

## UI, Onboarding, Accessibility, And Trust

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-039 | P0 | Fixed: first-time players now receive a persisted four-step path. | The Home surface makes feed, enter, discover and social goals explicit and survives interruption. | `smoke:onboarding` verifies all four steps and completion hiding. |
| PM-040 | P1 | The HUD exposes many icons and overlays at once. | The world competes with controls for attention. | Introduce progressive disclosure and reduce persistent chrome after onboarding. |
| PM-041 | P1 | Top toolbar actions rely heavily on icons. | New users must hover or guess what controls mean. | Add labels on first use, stronger tooltips, and grouped action hierarchy. |
| PM-042 | P1 | Map labels and zone hierarchy become hard to scan on smaller screens. | Wayfinding slows down and the map feels crowded. | Add zoom-aware labels, landmark prioritization, and a mobile list fallback. |
| PM-043 | P1 | Mobile movement and camera ergonomics have not been validated on real devices. | Touch players may struggle to move, look, and interact simultaneously. | Run device tests and redesign thumb zones, gesture conflicts, and action sizing. |
| PM-044 | P1 | Pointer-lock controls are not consistently discoverable. | Desktop players may click the world without understanding view capture. | Add contextual instructions, an unobtrusive pointer-lock prompt, and clearer escape feedback. |
| PM-045 | P1 | Focus order, keyboard navigation, and screen-reader coverage are incomplete. | Assistive-technology users cannot reliably operate the product. | Audit every interactive overlay, add focus traps/restoration, and test with keyboard-only navigation. |
| PM-046 | P1 | Contrast and color-only status cues are not audited. | Low-vision and colorblind players may miss state changes. | Add icon/text redundancy, contrast checks, and color-blind simulations for core HUD states. |
| PM-047 | P1 | Reconnect feedback is not a complete recovery flow. | Players may not know whether their pet or interaction state survived. | Add a persistent connection banner, retry status, and post-reconnect state reconciliation message. |
| PM-048 | P2 | Errors do not return players to the exact task they were performing. | A failed load or reconnect can force context rebuilding. | Preserve last zone, selected entity, and overlay state across recoverable failures. |
| PM-049 | P1 | Signs and labels can occlude subjects or nearby scenery. | Important landmarks and interactions become visually blocked. | Add occlusion-aware label fading and a prominence budget per screen region. |
| PM-050 | P2 | Safety controls are discoverable only after entering social UI. | Players may not know how to hide or block another user. | Surface privacy and safety controls in onboarding and the nearby card. |

## Performance, Networking, And Stability

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-051 | P0 | Static world movement is server-authoritative with client prediction smoothing. | Speed hacks, unknown zones, illegal teleports and static wall overlaps are corrected against the generated collision manifest. | Full dynamic-body authority and replayable movement commands; `smoke:movement` covers the current layer. |
| PM-052 | P1 | Fixed: interest management now uses zone sets plus radius-bucket candidates and exact distance checks. | The server no longer scans every session for each presence update. | Keep the 64-client production cap until browser soak evidence supports raising it. |
| PM-053 | P2 | The Three.js vendor chunk remains large, but it is now isolated from app, React, and UI chunks. | Unchanged app code no longer invalidates the largest renderer dependency. | Add richer renderer feature splitting only if transfer measurements justify the complexity. |
| PM-054 | P0 | Partial: desktop Metal and headless performance are now measured; mobile and p95 soak evidence remain open. | Desktop sessions are responsive; mobile thermal and sustained budgets are still unverified. | Add mobile and 30-minute p95/p99 memory, thermal and frame-time runs. |
| PM-055 | P1 | Fixed: a dedicated performance lane now enforces FPS, pixel ratio, shadow, foliage, material, mesh and triangle budgets. | Scene regressions fail a separate automated gate instead of hiding behind functional passes. | Keep the threshold in the performance lane when adding new content. |
| PM-056 | P1 | No 30-minute multiplayer soak test exists. | Memory leaks, socket drift, and long-session degradation can reach users. | Run reconnect, chat, interaction, and weather traffic for 30 minutes with memory and packet telemetry. |
| PM-057 | P2 | Presence still uses JSON rather than binary or quantized snapshots. | Bandwidth scales faster than necessary in crowded zones. | Prototype quantized transform fields and benchmark CPU, bytes, and browser compatibility. |
| PM-058 | P1 | Partial: global mesh, material and triangle budgets are enforced by `smoke:performance`. | Large scene regressions now fail, though per-zone attribution is not yet available. | Add per-zone draw-call and triangle attribution to the performance report. |

## Identity, Deployment, Moderation, And Operations

| ID | Priority | Pain point | Player impact | Next increment and acceptance |
|---|---|---|---|---|
| PM-059 | P0 | The project has no public deployment URL. | Players cannot actually enter unless they run the repository locally. | Deploy static frontend and persistent WebSocket service to a documented public staging URL. |
| PM-060 | P1 | There are no user accounts. | Identity, trust, and cross-session ownership are impossible. | Add GitHub OAuth through Auth.js or Supabase Auth with short-lived WebSocket tickets. |
| PM-061 | P1 | Partial: saves are versioned and now support export, validated import, cross-tab sync and deletion, but remain browser-local. | Users have local backup and deletion control; cross-device ownership still requires accounts. | Add managed Postgres saves and account ownership while retaining the export format. |
| PM-062 | P1 | Reports now enter a moderator queue with appeals and enforceable sanctions. | Abuse can be reviewed and muted, kicked or banned from the operator console. | Staffing, response targets and jurisdiction-specific retention remain operational work. |
| PM-063 | P2 | File backups and Postgres dump/restore drills are automated; migration rollback is snapshot-based. | Account evidence can be checksummed, restored into a scratch target and verified before release. | Managed point-in-time recovery and cross-region failover still require operator evidence. |
| PM-064 | P1 | Monitoring, alerting, feature flags, and kill switches are not operationalized. | Operators may learn about outages too late and cannot isolate regressions quickly. | Add external health checks, error tracking, latency alerts, and feature flags for expensive visual effects. |

## Recommended Next Ten

The next ten changes should be sequenced by visible payoff and dependency risk:

1. PM-026 foot IK and surface contact.
2. PM-003 foliage card shading.
3. PM-028 pet teleport removal.
4. PM-027 navigation graph.
5. PM-029 companion camera framing.
6. PM-039 first-session goal path.
7. PM-021 and PM-013 hero rig bone upgrades.
8. PM-006 shoreline depth and foam.
9. PM-051 movement validation.
10. PM-054 real-device performance baselines.

The rig replacement is deliberately not the first code change because it requires coordinated Blender, animation, weighting, and runtime work. The lower-risk visual and movement fixes should land first while maintaining a working test baseline.
