# Main Journey

Virtual Pet is one continuous story about one companion, not a gallery of unrelated scenes.

## Product Promise

Care for a companion at home, take the same pet into a living meadow, keep the discoveries you make, and bring a more personal companion back home.

```text
Care → Explore → Discover → Connect → Remember → Personalize
```

## Stage Contract

| Stage | Player intent | Visible system | Carries forward |
|---|---|---|---|
| Care | Prepare the companion | Feeding, rest, fullness, energy and readiness | Care state changes the pet in the world |
| Explore | Leave the room together | Sunny Meadow entry and map | Species, colors, proportions and accessories |
| Discover | Fill a blank field note | 27 zones, landmarks and discovery progress | Field notes and next destination |
| Connect | Share one small moment | Petting, play, wave and nearby companions | A saved memory or relationship beat |
| Remember | Return to the story | Memories journal and Meadow Trail recap | A permanent narrative record |
| Personalize | Make the companion feel personal | Customize identity, dyes and accessories | The same saved look appears in every scene |

## Information Hierarchy

- The primary navigation remains Home, Customize, Shared Meadow and Memories.
- Home presents one next step and one four-beat journey: Care, Explore, Discover and Connect.
- Sunny Meadow prioritizes the current route, nearby interaction and field-note progress.
- Memories explains how the world becomes a personal story instead of acting as a detached gallery.
- Customize states explicitly that the saved look travels into the shared world.
- Labs, moderation tools and experimental scene archives remain secondary and are not part of the first-time path.

## Acceptance Checks

`npm run smoke:journey` verifies:

1. Home exposes the four journey beats and the current progress.
2. Memories exposes the same story recap.
3. Customize explains and links to the world continuity.
4. The three routes render without browser errors.

The existing onboarding and mobile-navigation smoke tests remain required because they verify that the journey is actionable and that the next step stays usable on a 390x844 screen.
