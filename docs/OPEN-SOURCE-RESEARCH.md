# Open-Source Research: 100 Comparable Projects

## Scope and Method

Research date: 2026-11-25.

Sources:

- GitHub repository search API across focused queries for virtual pets, Three.js games, WebGL multiplayer, character controllers, procedural worlds, and browser 3D infrastructure.
- Hugging Face Spaces API across virtual-pet, Three.js, 3D-game, WebGL-world, and character-animation searches.
- Eighteen high-value READMEs plus official Three.js, glTF, Blender, Unity, and WebGL documentation were reviewed.
- Remaining projects were triaged from repository metadata, topics, activity, and public status.

The raw collection contained 128 unique GitHub repositories and 99 unique Hugging Face Spaces. This catalog selects the 100 most useful cases: 90 GitHub projects and 10 Hugging Face Spaces.

Full data:

- [open-source-projects.csv](research/open-source-projects.csv)
- [open-source-projects.json](research/open-source-projects.json)

## Portfolio Summary

- Multiplayer / networking: 21
- Procedural world / rendering: 19
- Virtual pet / companion: 11
- 3D web game / world: 10
- Hugging Face demo: 10
- Rendering engine: 3
- Character / animation: 2
- Character controller: 2
- Navigation: 2
- 3D presentation: 1
- Asset pipeline: 1
- Asset validation: 1
- Avatar runtime: 1
- Camera controls: 1
- First-person example: 1
- Framework renderer: 1
- Game engine: 1
- Game orchestration: 1
- Math utilities: 1
- Multiplayer driving: 1
- Multiplayer framework: 1
- Multiplayer platform: 1
- Network transport: 1
- Procedural 3D field guide: 1
- Procedural terrain: 1
- Rendering pipeline: 1
- Spatial acceleration: 1
- Three.js utilities: 1
- WebXR framework: 1

Decision meanings:

- **Adopt**: directly applicable or implemented in this repository.
- **Trial**: strong candidate for the next engineering iteration.
- **Reference**: useful comparison, not an immediate dependency.

## Cross-Project Findings

### Simulation and rendering boundaries

`Potrock/blockyard`, `Seeders/GUTS`, `yomotsu/meshwalk`, and `pmndrs/ecctrl` separate simulation or controller state from rendering and animation presentation. Headless tests and runtime state snapshots are common in the stronger projects.

### Replaceable network state

`geckos.io` avoids queueing stale game state and separates replaceable snapshots from reliable messages. `Colyseus` uses schema state, delta compression, and binary transport. The successful pattern is not merely WebSocket transport; it is explicit traffic priority and bounded queues.

### Adaptive quality

`ProceduralTerrains` combines GPU-tier presets, LOD budgets, caches, and a live performance overlay. The project now combines resolution scaling, bloom control, shadow-map tiers, and distance-based animation updates.

### Joint continuity and asset validation

The glTF specification defines linear-blend skinning and normalized joint weights. Blender and Unity documentation both emphasize joint influence trade-offs. The project now validates binary weight sums and joint indices, uses four influences per vertex, and keeps continuous skin beneath overlapping clothing.

### Procedural invariants and visual tests

`xr843/insect-world` demonstrates that procedural geometry needs symmetry, bounds, anchor, and browser tests. Legal geometry can still be oriented incorrectly. This project now has fixed-camera character silhouettes plus action regression.

### Maintenance and HMR

`hmans/composer-suite` treats HMR stability as a product requirement. The project now includes an English-only guard, CI, contribution guidance, Dependabot, and deterministic validation scripts.

## Immediate Migration Queue

| Priority | Pattern | Source examples | Project action |
|---|---|---|---|
| P0 | English-only repository and CI | Open-source maintenance norms | Implemented |
| P0 | Backpressure and stale-packet dropping | geckos.io, Colyseus | Implemented |
| P1 | Bounded movement substeps | meshwalk, ecctrl | Implemented |
| P1 | Snapshot interpolation and steering avoidance | meshwalk, Colyseus, geckos.io | Implemented |
| P1 | Frame-rate-independent damping | ecctrl, maath | Implemented |
| P1 | World-data contract tests | xr843/insect-world | Implemented |
| P1 | Cached VFX textures and bounded effects | Three.js examples, ecctrl | Implemented |
| P1 | Binary skin-weight validation | glTF, engine practice | Implemented |
| P2 | NavMesh pathfinding | three-pathfinding, recast-navigation-js | Evaluate before replacing steering |
| P2 | BVH picking and camera queries | three-mesh-bvh | Evaluate after profiling |
| P2 | Schema/delta state synchronization | Colyseus | Next networking milestone |
| P3 | Worker-based generation or physics | blockyard, three-mesh-bvh | Only after main-thread profiling |
| P3 | Standardized avatar interchange | three-vrm, glTF | Future asset-pipeline decision |

## Search Queries

Successful GitHub API searches:

- `threejs virtual pet`
- `three.js virtual pet`
- `three.js multiplayer game`
- `webgl multiplayer game`
- `three.js procedural world`
- `three.js game`

Additional targeted queries were attempted but hit rate limits or timed out, so the report only counts repositories that were actually retrieved.

Successful Hugging Face Space searches:

- `virtual pet`
- `threejs game`
- `3d game`
- `webgl world`
- `three.js`
- `character animation`

## Project Catalog

| # | Source | Project | Stars/Likes | Category | Decision | Migration value |
|---:|---|---|---:|---|---|---|
| 1 | GitHub | [cconsta1/tamagotchi](https://github.com/cconsta1/tamagotchi) | 6 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 2 | GitHub | [smouj/asciicritters](https://github.com/smouj/asciicritters) | 1 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 3 | GitHub | [AndyGura/gg-web-engine](https://github.com/AndyGura/gg-web-engine) | 11 | Character / animation | Reference | Controller-animation separation, rig contracts, blend/state management, and pose regression. |
| 4 | GitHub | [Kevin-Liu-01/Claude-of-Tanks](https://github.com/Kevin-Liu-01/Claude-of-Tanks) | 550 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 5 | GitHub | [ZyFou/ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains) | 732 | Procedural terrain | Adopt | Adopt explicit quality presets and cache/LOD instrumentation before adding density. |
| 6 | GitHub | [WuJunwei2003/McDonald-pet](https://github.com/WuJunwei2003/McDonald-pet) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 7 | GitHub | [ElsharQia-Games/blockcraft-battle-ground](https://github.com/ElsharQia-Games/blockcraft-battle-ground) | 4 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 8 | GitHub | [xr843/insect-world](https://github.com/xr843/insect-world) | 815 | Procedural 3D field guide | Trial | Add invariant tests for procedural geometry and data-visual anchor joins. |
| 9 | GitHub | [elsilv/meowmundo](https://github.com/elsilv/meowmundo) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 10 | GitHub | [sanjuhs/build-small-hackathon-v1](https://github.com/sanjuhs/build-small-hackathon-v1) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 11 | GitHub | [ameerul-muminin/fly-tamagotchi](https://github.com/ameerul-muminin/fly-tamagotchi) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 12 | GitHub | [liyupi/niulai-game](https://github.com/liyupi/niulai-game) | 15 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 13 | GitHub | [Seeders/GUTS](https://github.com/Seeders/GUTS) | 14 | Game engine | Trial | Add deterministic diagnostics before prediction or reconciliation. |
| 14 | GitHub | [Potrock/blockyard](https://github.com/Potrock/blockyard) | 8 | Multiplayer platform | Trial | Separate simulation from presentation where practical and add headless tests. |
| 15 | GitHub | [blaze33/droneWorld](https://github.com/blaze33/droneWorld) | 336 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 16 | GitHub | [matthew-kissinger/sds](https://github.com/matthew-kissinger/sds) | 12 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 17 | GitHub | [JohansenJunias20/portofolio](https://github.com/JohansenJunias20/portofolio) | 223 | Multiplayer / networking | Trial | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 18 | GitHub | [Faizankhan17623/OpenCity](https://github.com/Faizankhan17623/OpenCity) | 3 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 19 | GitHub | [MengTo/sylva](https://github.com/MengTo/sylva) | 362 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 20 | GitHub | [StarKnightt/jungle-trail](https://github.com/StarKnightt/jungle-trail) | 318 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 21 | GitHub | [mangobanaani/voxelworld](https://github.com/mangobanaani/voxelworld) | 2 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 22 | GitHub | [hexianWeb/lego-stylized-nature](https://github.com/hexianWeb/lego-stylized-nature) | 63 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 23 | GitHub | [stas4000/luminous-lake](https://github.com/stas4000/luminous-lake) | 3 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 24 | GitHub | [atxgreene/Ugh-Guys-](https://github.com/atxgreene/Ugh-Guys-) | 10 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 25 | GitHub | [KrasimirKralev/harvest-hollow](https://github.com/KrasimirKralev/harvest-hollow) | 17 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 26 | GitHub | [Resaki1/taal](https://github.com/Resaki1/taal) | 13 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 27 | GitHub | [StarKnightt/tiny-planet](https://github.com/StarKnightt/tiny-planet) | 4 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 28 | GitHub | [DanieliusIsiunas/pastel-harbour](https://github.com/DanieliusIsiunas/pastel-harbour) | 3 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 29 | GitHub | [StarKnightt/cinder-ops](https://github.com/StarKnightt/cinder-ops) | 2 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 30 | GitHub | [muratkamci/Lineworld](https://github.com/muratkamci/Lineworld) | 2 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 31 | GitHub | [EvanBacon/Expo-Crossy-Road](https://github.com/EvanBacon/Expo-Crossy-Road) | 1165 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 32 | GitHub | [bridge-mind/leonida](https://github.com/bridge-mind/leonida) | 603 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 33 | GitHub | [hmans/composer-suite](https://github.com/hmans/composer-suite) | 570 | Game orchestration | Trial | Keep world state outside render-only modules and make HMR deterministic. |
| 34 | GitHub | [LBALab/lba2remake](https://github.com/LBALab/lba2remake) | 290 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 35 | GitHub | [SuboptimalEng/three-js-games](https://github.com/SuboptimalEng/three-js-games) | 278 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 36 | GitHub | [AskAlice/threejs-worldgen](https://github.com/AskAlice/threejs-worldgen) | 5 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 37 | GitHub | [paulrobello/cube-world](https://github.com/paulrobello/cube-world) | 5 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 38 | GitHub | [corosolto/client](https://github.com/corosolto/client) | 263 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 39 | GitHub | [mrzh7/scam-with-your-friends-web](https://github.com/mrzh7/scam-with-your-friends-web) | 256 | Multiplayer / networking | Trial | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 40 | GitHub | [1391819/interactive-low-poly-environment](https://github.com/1391819/interactive-low-poly-environment) | 21 | Character / animation | Reference | Controller-animation separation, rig contracts, blend/state management, and pose regression. |
| 41 | GitHub | [adamsol/ThreeStudio](https://github.com/adamsol/ThreeStudio) | 193 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 42 | GitHub | [JohannesHoppe/SolarTournament](https://github.com/JohannesHoppe/SolarTournament) | 18 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 43 | GitHub | [jarvisar/citydriver2](https://github.com/jarvisar/citydriver2) | 3 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 44 | GitHub | [kamalesh404/velocity.io](https://github.com/kamalesh404/velocity.io) | 13 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 45 | GitHub | [sanjula77/3d-virtual-pet-threejs](https://github.com/sanjula77/3d-virtual-pet-threejs) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 46 | GitHub | [Lallassu/wizardwarz](https://github.com/Lallassu/wizardwarz) | 308 | Multiplayer / networking | Trial | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 47 | GitHub | [brunosimon/infinite-world](https://github.com/brunosimon/infinite-world) | 642 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 48 | GitHub | [hexianWeb/Third-Person-MC](https://github.com/hexianWeb/Third-Person-MC) | 198 | Procedural world / rendering | Trial | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 49 | GitHub | [MankyDanky/web-racing](https://github.com/MankyDanky/web-racing) | 34 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 50 | GitHub | [andrewwoan/PSU-VR](https://github.com/andrewwoan/PSU-VR) | 148 | Multiplayer / networking | Trial | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 51 | GitHub | [alexprut/earth-defender](https://github.com/alexprut/earth-defender) | 20 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 52 | GitHub | [baysaI/oiia-cat](https://github.com/baysaI/oiia-cat) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 53 | GitHub | [tdries/tamareddtchy](https://github.com/tdries/tamareddtchy) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 54 | GitHub | [aablinov/malina](https://github.com/aablinov/malina) | 13 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 55 | GitHub | [light-merch/TRON_multiplayer](https://github.com/light-merch/TRON_multiplayer) | 9 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 56 | GitHub | [reneodlt/civitas](https://github.com/reneodlt/civitas) | 9 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 57 | GitHub | [timriker/bzo](https://github.com/timriker/bzo) | 42 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 58 | GitHub | [mertertek/secret-table-game](https://github.com/mertertek/secret-table-game) | 8 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 59 | GitHub | [johanzhu/voxelShooting](https://github.com/johanzhu/voxelShooting) | 7 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 60 | GitHub | [CodingFreeze/WorldCreator](https://github.com/CodingFreeze/WorldCreator) | 2 | Procedural world / rendering | Reference | Deterministic generation, LOD budgets, caches, batching, and controlled visual variation. |
| 61 | GitHub | [Steve245270533/gallery](https://github.com/Steve245270533/gallery) | 783 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 62 | GitHub | [EvanBacon/pillar-valley](https://github.com/EvanBacon/pillar-valley) | 774 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 63 | GitHub | [GoStudios-Real/care-grow-an-chicken](https://github.com/GoStudios-Real/care-grow-an-chicken) | 0 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 64 | GitHub | [rsamwilson2323-cloud/petopia](https://github.com/rsamwilson2323-cloud/petopia) | 5 | Virtual pet / companion | Reference | Care-state modeling, local persistence, compact interaction loops, and companion presentation. |
| 65 | GitHub | [NaJ64/ballast](https://github.com/NaJ64/ballast) | 10 | Multiplayer / networking | Reference | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 66 | GitHub | [mohsenheydari/three-fps](https://github.com/mohsenheydari/three-fps) | 230 | First-person example | Reference | Use as a small reference for first-person input and feedback layering. |
| 67 | GitHub | [VinayMatta63/threejs-portfolio](https://github.com/VinayMatta63/threejs-portfolio) | 229 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 68 | GitHub | [RandomityGuy/MBHaxe](https://github.com/RandomityGuy/MBHaxe) | 231 | Multiplayer / networking | Trial | Room lifecycle, interest management, interpolation, reconnect/backoff, and slow-client handling. |
| 69 | GitHub | [wwwtyro/Astray](https://github.com/wwwtyro/Astray) | 611 | 3D web game / world | Trial | Scene composition, render budgets, input architecture, asset loading, and browser QA. |
| 70 | GitHub | [WilliamAvHolmberg/glenn-explore](https://github.com/WilliamAvHolmberg/glenn-explore) | 434 | Multiplayer driving | Reference | Study external map coordinates and service boundaries for large worlds. |
| 71 | GitHub | [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 33925 | Framework renderer | Adopt | Keep scene components isolated and testable; consider offscreen rendering for heavy workloads. |
| 72 | GitHub | [pmndrs/drei](https://github.com/pmndrs/drei) | 10196 | Three.js utilities | Adopt | Reuse proven helpers instead of duplicating camera, loader, and billboard behavior. |
| 73 | GitHub | [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | 2994 | Rendering pipeline | Adopt | Merge compatible post effects and measure them separately from scene cost. |
| 74 | GitHub | [pmndrs/ecctrl](https://github.com/pmndrs/ecctrl) | 823 | Character controller | Trial | Separate controller state from animation presentation and avoid per-frame React rerenders. |
| 75 | GitHub | [yomotsu/meshwalk](https://github.com/yomotsu/meshwalk) | n/a | Character controller | Trial | Use deterministic movement updates and keep rendering interpolation separate. |
| 76 | GitHub | [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 3586 | Spatial acceleration | Trial | Add spatial acceleration before multiplying mesh raycasts or camera queries. |
| 77 | GitHub | [isaacmason/three-pathfinding](https://github.com/isaacmason/three-pathfinding) | n/a | Navigation | Trial | Introduce a NavMesh before growing custom pet/NPC steering indefinitely. |
| 78 | GitHub | [recastnavigation/recast-navigation-js](https://github.com/recastnavigation/recast-navigation-js) | n/a | Navigation | Reference | Prefer a mature navigation stack for production-scale agent movement. |
| 79 | GitHub | [colyseus/colyseus](https://github.com/colyseus/colyseus) | 7581 | Multiplayer framework | Trial | Adopt delta snapshots when presence packets are no longer sufficient. |
| 80 | GitHub | [geckosio/geckos.io](https://github.com/geckosio/geckos.io) | 1489 | Network transport | Adopt | Bound queues and separate replaceable snapshots from reliable events. |
| 81 | GitHub | [pixiv/three-vrm](https://github.com/pixiv/three-vrm) | 2306 | Avatar runtime | Reference | Define a stable humanoid and accessory contract for future asset interchange. |
| 82 | GitHub | [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | 2100 | Asset pipeline | Trial | Automate post-export asset checks and budget enforcement. |
| 83 | GitHub | [google/model-viewer](https://github.com/google/model-viewer) | 8355 | 3D presentation | Reference | Reuse accessible loading and stable camera framing conventions. |
| 84 | GitHub | [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | 1175 | Asset validation | Reference | Use reference fixtures for loader and skinning regression tests. |
| 85 | GitHub | [mrdoob/three.js](https://github.com/mrdoob/three.js) | 119324 | Rendering engine | Adopt | Audit resource lifetime, material visibility, skinning, and render-target sizing against engine conventions. |
| 86 | GitHub | [playcanvas/engine](https://github.com/playcanvas/engine) | 17368 | Rendering engine | Reference | Study asset registries and explicit resource lifetimes for long sessions. |
| 87 | GitHub | [A-Frame/aframe](https://github.com/A-Frame/aframe) | n/a | WebXR framework | Reference | Study entity/component boundaries and scene metadata. |
| 88 | GitHub | [BabylonJS/Babylon.js](https://github.com/BabylonJS/Babylon.js) | 26441 | Rendering engine | Reference | Study staged asset loading, animation groups, and runtime diagnostics. |
| 89 | GitHub | [yomotsu/camera-controls](https://github.com/yomotsu/camera-controls) | 2456 | Camera controls | Reference | Adopt only after compatibility tests with the current controller. |
| 90 | GitHub | [pmndrs/maath](https://github.com/pmndrs/maath) | 1350 | Math utilities | Reference | Use shared damping/easing primitives for frame-rate-independent motion. |
| 91 | Hugging Face | [dorumon/3D-Game-Maker](https://huggingface.co/spaces/dorumon/3D-Game-Maker) | 258 | Hugging Face demo | Trial | Study compact scene-editor/runtime UX and reusable object presets. |
| 92 | Hugging Face | [belinghy/character-animation-motion-vaes](https://huggingface.co/spaces/belinghy/character-animation-motion-vaes) | 85 | Hugging Face demo | Trial | Compare generative motion latent spaces with clip libraries; primarily an authoring reference. |
| 93 | Hugging Face | [townbox/character-animation-for-agents](https://huggingface.co/spaces/townbox/character-animation-for-agents) | 7 | Hugging Face demo | Trial | Study machine-readable animation contracts and agent-facing controls. |
| 94 | Hugging Face | [Umama-at-Bluchip/threejs-avatar-demo](https://huggingface.co/spaces/Umama-at-Bluchip/threejs-avatar-demo) | 7 | Hugging Face demo | Trial | Reference minimal avatar framing, loading states, and camera defaults. |
| 95 | Hugging Face | [v-mkrtumy/threejs-smoke-plume-study](https://huggingface.co/spaces/v-mkrtumy/threejs-smoke-plume-study) | 0 | Hugging Face demo | Reference | Tune particle density, opacity, and overdraw for waterfall and weather effects. |
| 96 | Hugging Face | [Asamiiiii/threejs-laser-impact-wall](https://huggingface.co/spaces/Asamiiiii/threejs-laser-impact-wall) | 0 | Hugging Face demo | Reference | Pool short-lived impact effects instead of allocating meshes per event. |
| 97 | Hugging Face | [paslan/threejs-teleport-landing-ring](https://huggingface.co/spaces/paslan/threejs-teleport-landing-ring) | 0 | Hugging Face demo | Reference | Reuse lightweight ring and arrival feedback patterns for waypoints. |
| 98 | Hugging Face | [karmic012/virtual-pet-palooza](https://huggingface.co/spaces/karmic012/virtual-pet-palooza) | 0 | Hugging Face demo | Reference | Compare compact care-stat UI, scene switching, and companion state presentation. |
| 99 | Hugging Face | [JohnVeds15/code-drawn-virtual-pet](https://huggingface.co/spaces/JohnVeds15/code-drawn-virtual-pet) | 0 | Hugging Face demo | Reference | Use procedural silhouettes and no-texture visuals as a resilient fallback strategy. |
| 100 | Hugging Face | [awacke1/HTML5-ThreeJS-3D](https://huggingface.co/spaces/awacke1/HTML5-ThreeJS-3D) | 5 | Hugging Face demo | Trial | Use the demo collection as a catalogue of small camera, input, and interaction experiments. |

## Applied Water And Wind Patterns

The current water and wind pass borrows design patterns, not copied application code:

- `three/examples/jsm/objects/Water.js` (Three.js, MIT): reflection, distortion, animated water normals, and sun-highlight structure. This project adopts the lightweight animated-normal and specular ideas, while postponing a second mirror render pass because it conflicts with the current 4K capture and latency budgets.
- `stas4000/luminous-lake` (MIT): separation of transparent water, wind-driven surface changes, and environmental motion. The project applies the same separation with dynamic bump scale, roughness modulation, shore foam, and bounded ripple rings.
- `StarKnightt/tiny-planet` (MIT): shoreline and wind-aware world dressing. The project uses the pattern for edge foam and periodic leaf gusts.
- Hugging Face `v-mkrtumy/threejs-smoke-plume-study`: bounded density and overdraw. Wind leaves use a 42-particle cap and shared textures instead of allocating an unbounded emitter.

Any future direct code reuse must retain the upstream MIT notice and pass the same browser, memory, and 4K capture checks.

## Limitations

- Most projects were triaged from metadata rather than a full source audit.
- Star counts and activity are snapshots and will drift.
- Similarity is broad: direct virtual pets, browser 3D games, multiplayer infrastructure, controllers, and rendering tools are mixed intentionally.
- Popularity is not proof of fit. A pattern is adopted only after tests in this repository.
