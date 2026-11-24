# 7-Minute Course Demo

## Preparation

1. Run `npm run dev`.
2. Open the Home route in one Chrome tab.
3. Keep a second `/world` tab ready.
4. Ensure browser zoom is 100% and the window is at least 1280px wide.
5. If multiplayer is being demonstrated live, both tabs must use the same browser profile and origin.

## 0:00–0:40 — Home care and identity

- Start in **My room**.
- Feed the companion and show that the care state is saved.
- Open **Customize** and point out the carried species, colours and accessory.
- Return Home and click **Take your companion outside**.

## 0:40–1:20 — Enter the shared world

- Show the entry screen: one world, sixteen zones and resident pairs.
- Enter with a nickname.
- Point out that the companion appearance is the one from Home.
- Point out the Blender skinned characters and clip-driven idle/walk/social animations.
- Show the HUD: zone, online count, weather, FPS, map, chat and photo tools.

## 1:20–2:10 — Movement and second player

- Move with `WASD`, run with `Shift`, drag the camera and select a nearby pet.
- In the second tab, enter the meadow with another nickname.
- Return to tab A and point out that the online count increased.
- Show the other player and pet in the world.

## 2:10–3:00 — Pet interaction

- Use **Nearby** to choose the closest companion.
- Show the distance and the **Ready to say hello** state.
- Pet the companion and explain:
  - permission setting;
  - interaction lock;
  - cooldown/busy state;
  - synchronized event across tabs.
- Optionally show **Play** to demonstrate pet-to-pet interaction.

## 3:00–3:50 — World map

- Open `M`.
- Point out the sixteen zones, POI icons, live player/pet markers and activity hotspots.
- Set a waypoint to **Fetch field** and show the route line.
- Use **Demo travel** to jump to the play garden for the rest of the presentation.

## 3:50–4:40 — Chat and weather

- Open chat.
- Send a quick phrase in **World** chat.
- Show the message arriving in tab B.
- Change weather to **Golden hour** and point out that tab B sees the same weather.
- Briefly mention sunset/rain/night are generated in code.

## 4:40–5:30 — Shared activity

- Start the 45-second **Fetch challenge**.
- Show the same activity appearing in tab B.
- Throw the shared ball and point out the synchronized score.
- Explain that the course version uses one shared activity context; full object-lock and anti-cheat services are future work.

## 5:30–6:10 — Safety and debug tools

- Open Help and show the petting permission toggle.
- Block a player from chat and point out that their local chat/presence disappears.
- Open the debug console:
  - weather controls;
  - POI travel;
  - recall pet;
  - reset demo world.

## 6:10–7:00 — Requirements and limitations

- Show `docs/REQUIREMENTS.md`.
- Report the current counts: 217 requirement-level items, 150 implemented, 32 partial, 35 planned.
- Be explicit about the prototype boundary:
  - same-browser tabs, not a production server;
  - simplified pet navigation;
  - one shared activity;
  - no broad moderation or sharding backend.
- End on the map or shared pet interaction as the visual summary.

## Failure recovery

- If a pet is stuck, use **Recall pet** in the debug console.
- If a client is in the wrong location, use a POI **Demo travel** action.
- If the scene is cluttered, press the reset button in the debug console.
- If networking fails between tabs, continue with one tab and show the recorded smoke-test screenshots in `docs/screenshots`.

## Questions to expect

### Is this one world or many rooms?

The prototype has one logical public world. The future production design may use transparent technical shards for capacity, but users should not create or select rooms.

### Why BroadcastChannel instead of a server?

It validates the co-presence and interaction loop without spending the course schedule on backend hosting. The packet and entity contracts are separated so a WebSocket/authoritative server can replace the transport.

### How would this scale?

Use an authoritative world server, spatial partitioning, interest management, network LOD, zone processes and transparent sharding. See `docs/ARCHITECTURE.md`.
