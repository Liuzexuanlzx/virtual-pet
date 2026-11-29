# Pittura Scene Archive

The `pittura-3d` and `pittura-html` branches contained the same six standalone Three.js scene files. They remain visual prototypes rather than playable runtime modules, but `/scene-lab` now exposes them through an in-app preview gallery.

## Archived Here

| Archive file | Original scene |
|---|---|
| `spring-art-studio.html` | Spring art studio tower |
| `summer-jacaranda-station.html` | Summer jacaranda station |
| `autumn-maple-island.html` | Autumn maple pavilion island |
| `desktop-pet-room.html` | Desktop-pet custom room |

Open `outputs/pittura/index.html` to browse the raw archive, or use the application route `/scene-lab` for the integrated gallery and full-screen viewer.

The staged promotion plan is documented in [PITTURA-INTEGRATION-PLAN.md](PITTURA-INTEGRATION-PLAN.md).

## Existing Duplicates

Two branch files were byte-for-byte duplicates of demos already tracked in `main`:

| Branch file | Existing file |
|---|---|
| Winter hot-spring courtyard | `outputs/snow-night-hot-spring.html` |
| Sakura waterside room | `outputs/two_pets_place_1_sakura.html` |

They were intentionally not copied again.

## Runtime Policy

- These files are reference artifacts and are not part of `npm run build`.
- `vite.config.ts` limits dependency pre-bundling to the application `index.html`, so archived standalone scenes do not trigger GSAP/CDN scan failures in normal development.
- Promote a scene into the product only after translating its UI, replacing remote CDN dependencies with local packages, adding loading/performance budgets, and connecting it to a tested route.
