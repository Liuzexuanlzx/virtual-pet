# Shared World Architecture

## Scope

Virtual Pet has two distinct spaces:

| Space | Responsibility |
|---|---|
| Home | Private care, feeding, sleeping, customization, local persistence and memories |
| Sunny Meadow | Public player/pet co-presence, social interaction, map navigation, world events and activities |

The world is intentionally modeled as **one public space**. There is no user-facing room creation, room code or room owner flow in the prototype.

## Runtime layers

```text
React pages
  ├─ Home pages / care state (localStorage)
  └─ World.tsx
       ├─ WorldCanvas.tsx
       │    └─ WorldScene (Three.js)
       │         ├─ player controls + camera
       │         ├─ pet rigs, following and reactions
       │         ├─ zones, props, weather and effects
       │         └─ selection and interaction animation
       ├─ WorldMap.tsx
       │    ├─ live snapshot markers
       │    ├─ POIs / zones
       │    └─ waypoint + demo travel
       └─ useWorldPresence.ts
            ├─ same-origin BroadcastChannel presence packets
            ├─ chat packets
            ├─ interaction packets
            ├─ weather packets
            └─ activity packets
```

## Main data flow

1. `World.tsx` creates a unique tab session ID.
2. `WorldCanvas` creates `WorldScene` and passes the Home pet profile into the 3D world.
3. `WorldScene` emits a `WorldSnapshot` approximately every 220 ms.
4. The page converts that snapshot into a `PeerPresence` packet.
5. `useWorldPresence` broadcasts presence every 260 ms.
6. Other tabs receive presence and pass remote peers into `WorldCanvas`.
7. `WorldScene.syncRemotePeers()` creates/updates/removes remote avatar and pet groups.
8. Interaction/weather/activity packets are broadcast separately and applied by every tab.

## Why BroadcastChannel

`BroadcastChannel('virtual-pet-world-v1')` is enough to demonstrate real co-presence between browser tabs without spending the course schedule on authentication, hosting and server provisioning.

It has clear limitations:

- same browser/origin only;
- no authority or validation;
- no persistence after all tabs close;
- no interest management;
- no protection from modified clients.

The entity and packet types are intentionally explicit so the transport can be replaced by a WebSocket server later.

## World data model

`src/world/worldData.ts` owns:

- sixteen world zones;
- POIs and map coordinates;
- resident player/pet definitions;
- player and pet presence payloads;
- chat, interaction, weather and activity packets;
- map snapshots and selected-entity contracts;
- deterministic helper functions.

Adding a new zone or POI should not require changes inside the map UI or the 3D renderer unless a new visual archetype is needed.

## 3D scene organization

### Character asset path

`src/three/worldAssets.ts` loads seven Blender-produced glTF assets:

- three player variants with 21-bone rigs and ten clips;
- four pet species with 24-bone rigs and nine clips.

Each instance is cloned with `SkeletonUtils`, receives independent materials for tinting, and owns an `AnimationMixer`. The world remains compatible with the earlier procedural avatar fallback.

`src/three/worldBuilders.ts` constructs a code-generated environment with curved paths, sixteen zones and instanced ground detail:

- ground, curved paths, plaza, fountain, Wildflower Rise, Sunset Orchard, Great Oak and Willow Creek;
- play garden, rest canopy, pond, stage, photo zone and grove;
- trees, lamps, signs, benches and decorative props;
- rain particles, clouds, butterflies and night fireflies;
- a reusable player-avatar generator.

`src/three/world.ts` owns dynamic behavior:

- player movement and third-person camera;
- local/remote player interpolation;
- local pet follow, recall and wandering;
- deterministic resident patrols;
- selection raycasting and highlight ring;
- interaction locks, heart effects and action state;
- weather transitions, procedural ground textures and adaptive postprocessing;
- map snapshot emission;
- PNG capture for photo mode.

## Scaling path

A production implementation should preserve the same domain types but replace the transport and runtime authority:

1. **Authoritative world server** owns player session, pet ownership, movement validation, interaction locks, object occupancy and activity state.
2. **Spatial grid** indexes players, pets and objects by world region.
3. **Interest management** sends each client only nearby/relevant entities at an appropriate update rate.
4. **Network LOD** reduces update frequency and animation detail for distant entities.
5. **Zone partitioning** lets one logical world span multiple server processes.
6. **Transparent sharding** handles population overflow without exposing rooms to players.
7. **Persistent social services** store friendships, pet relationships, reports and moderation state.
8. **Observability** records tick time, bandwidth, failed joins, interaction conflicts, FPS and client disconnects.

## Major production gaps

- full navigation mesh and dynamic obstacle support;
- server-side moderation and evidence retention;
- true reconnect and identity restoration;
- transactional object/activity locking;
- content pipeline validation and remote asset compatibility;
- large-scale bots/load testing;
- accessibility and localisation audit.
