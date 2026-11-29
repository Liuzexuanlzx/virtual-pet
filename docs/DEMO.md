# Seven-Minute Demo Script

## Preparation

- Run `npm run dev:world`.
- Open one Home window and one separate browser context for multiplayer.
- Start from a states that can demonstrate fullness or energy affecting World actions.
- Open `docs/REQUIREMENTS.md` in a second tab if the evaluator asks about coverage.

## 0:00–0:40 — Home and Pet Identity

- Open Home and point out Fullness, Energy, Mood, Sleep, and Field Notes.
- Feed the pet and show the mouth animation and fullness result.
- Open Customize briefly and show color, accessory, and size controls.
- State that these values are carried into the 3D world.

## 0:40–1:20 — Entry State

- Return Home and select **Take Momo outside**.
- On the entry screen, identify:
  - 24 garden zones;
  - 16 resident groups;
  - current Fullness / Energy / readiness;
  - `Outfit + care synced`;
  - next Field Notes target.
- Enter a name and continue.

## 1:20–2:10 — World, Camera, and Pet State

- Point out the 168 m shared world and first-person default.
- Click the canvas to capture the pointer, then use `V` to show third person.
- Show the Blender-skinned player, pet accessory, gaze, and footstep particles.
- Open the volume button to demonstrate procedural wind and birds.
- Identify HUD information:
  - server transport;
  - global online population;
  - FPS;
  - zone and weather;
  - mood, fullness, energy, and Field Notes.
- Explain that the pet's size, colors, and accessory came from Home.

## 2:10–3:00 — Two Clients and Interest Management

- Enter the world from a second isolated browser context.
- Confirm both clients see the higher total population and nearby peers.
- Explain that the server does not broadcast every position to everyone:
  - same zone or within 42 m;
  - total population is carried by `world-meta`;
  - capacity is 64 clients.
- If time permits, run `WORLD_LOAD_CLIENTS=64 npm run smoke:load` to show the production cap in three distant groups and the nearest-20 visibility ceiling.

## 3:00–3:50 — Map and Exploration

- Open the map with `M`.
- Show the 24 zones, POIs, and player/pet markers.
- Point out desaturated undiscovered areas and Field Notes progress.
- Select **Fetch field** and show the waypoint line.
- Use **Demo travel** to reach Play Garden.
- Mention Festival Green, Lavender Farm, Sunrise Terrace, and Crystal Falls.

## 3:50–4:40 — Pet Interaction and Server Lock

- Use Nearby to select another player's pet.
- Show fullness, energy, distance, and permission state.
- Select **Pet**:
  - 3D hearts and sparkles;
  - pet reaction clip;
  - server target lock;
  - synchronized interaction on the second client.
- Explain that the server rejects interactions that are too far away or already locked.
- If readiness is low, return Home, feed or rest, then retry.

## 4:40–5:30 — Chat, Weather, and Shared Activity

- Open chat and send `Hello!` to World.
- Confirm the second client receives it and the speaker plays Speak with a 3D bubble.
- Switch the weather to Golden hour and show both clients receiving the change.
- Start the 45-second fetch challenge, throw the ball, and show the shared score.
- State that shared fetch is a single-activity prototype; production requires activity instances, rewards, and anti-cheat.

## 5:30–6:10 — New Zones and Rendering Engineering

- Use demo travel to visit:
  - **Festival Green**: maypole, bunting, picnic blankets;
  - **Lavender Farm**: windmill, greenhouse, lavender rows;
  - **Sunrise Terrace**: layered lookout, telescope, sundial;
  - **Crystal Falls**: cliffs, water ribbons, pool, ferns.
- Explain static batching, player-following shadows, animal/pet LOD, and adaptive resolution.

## 6:10–7:00 — Requirements, Limits, and Conclusion

- Open `docs/REQUIREMENTS.md`.
- Summarize the matrix: 247 requirements, 184 implemented, 34 partial, 29 design/future items.
- Show the action bar: Wave, Cheer, Dance, Point, Throw, and Pet trick. Point out remote synchronization.
- State clearly:
  - WebSocket and a 64-client load test exist;
  - accounts, database, authoritative movement, spatial index, and transparent sharding do not;
  - characters are generated low-poly assets, not commercial handcrafted art;
  - pet movement is steering, not NavMesh/IK.
- End on Crystal Falls or a two-player pet interaction.

## Failure Recovery

- Pet stuck: use the debug console's **Recall pet** action.
- Wrong position: Map → POI → **Demo travel**.
- WebSocket unavailable: the page shows `Retrying` and falls back to browser communication.
- Server stopped: run `npm run dev:world`; clients reconnect with exponential backoff.
- Two-client demo fails: use the screenshots from `npm run smoke:ws` as evidence.

## Questions to Expect

### One world or many rooms?

One logical public world is visible to users. Future capacity work may use transparent technical shards, but users do not create or select rooms.

### Why keep BroadcastChannel?

It is only a course-demo fallback. WebSocket is the primary path and owns interest management, interaction distance checks, locks, rate limiting, and observability.

### How can it scale?

Add authoritative movement, binary/quantized delta compression, network priorities, cross-process handoff, and transparent sharding. The current project has an in-process bucketed interest index, not a production MMO architecture.

### Why is this not commercial-quality?

World content, character art, facial/cloth/IK systems, accounts, moderation, authoritative networking, live operations, and mobile UX are still below a commercial bar. It is a production-inspired course vertical slice.
