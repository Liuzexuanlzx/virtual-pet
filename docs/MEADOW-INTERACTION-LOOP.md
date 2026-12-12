# Meadow Interaction Loop

The shared product direction is one connected third-person/first-person 3D world. Separate room-style activities should not compete with Sunny Meadow for attention.

## Player Loop

1. Care for the companion and customize its look in My room.
2. Enter Sunny Meadow with the same companion.
3. Walk near another pet. A contextual **Meet** button appears without opening a separate activity page.
4. Say hello, offer a treat when needed, and choose an activity such as **Play ball** or **Sing together**.
5. Both pets play in place inside the current meadow zone. The interaction is shared through presence and can become a memory.
6. Return to My room to continue care and decoration.

## Product Rules

- Sunny Meadow is the only shared social space.
- Scenic locations are places inside that world, not separate rooms.
- Player and pet actions remain visible in the same scene.
- The old `/park-date` link redirects to `/world?map=1` for compatibility.
- The standalone puzzle route, button and components are removed.
- Desktop companion shortcuts point to Sunny Meadow instead of a separate park page.
- Mobile tools are limited to seven visible choices: Pet, weather, view, actions, photo, drawing and help.

## Regression Contract

`npm run smoke:meadow-interaction` verifies:

- a nearby pet produces the contextual Meet prompt;
- the selection panel is labelled **Meet in Sunny Meadow**;
- a first-time greeting can be completed and both pets enter the Play action;
- `/park-date` redirects into the same Sunny Meadow world.
