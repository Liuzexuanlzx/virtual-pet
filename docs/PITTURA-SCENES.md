# Pittura Scene Archive

The source archives now contain seven standalone Three.js scenes. Six came from the matching `pittura-3d` and `pittura-html` branches; the fluffy-mochi studio was promoted from the course-modeling folder after its unique imports were converted to the same local runtime policy. They remain visual prototypes rather than playable runtime modules, but `/scene-lab` exposes all seven through an in-app preview gallery.

## Archived Here

| Archive file | Original scene |
|---|---|
| `spring-art-studio.html` | Spring art studio tower |
| `summer-jacaranda-station.html` | Summer jacaranda station |
| `autumn-maple-island.html` | Autumn maple pavilion island |
| `desktop-pet-room.html` | Desktop-pet custom room |
| `fluffy-mochi-studio.html` | Fluffy mochi pet creation studio |

Open `outputs/pittura/index.html` to browse the raw source archive, or use the application route `/scene-lab` for the integrated gallery and full-screen viewer. Production builds copy all seven scenes into `dist/pittura` with local Three/GSAP vendor files.

The staged promotion plan is documented in [PITTURA-INTEGRATION-PLAN.md](PITTURA-INTEGRATION-PLAN.md).

## Existing Duplicates

Two branch files were byte-for-byte duplicates of demos already tracked in `main`:

| Branch file | Existing file |
|---|---|
| Winter hot-spring courtyard | `outputs/snow-night-hot-spring.html` |
| Sakura waterside room | `outputs/two_pets_place_1_sakura.html` |

They were intentionally not copied again.

## Runtime Policy

- The source HTML remains a reference artifact, but production builds transform its import map to local vendor paths.
- `check:runtime` rejects CDN runtime URLs in production HTML and verifies the local vendor files.
- The vendored runtime is pinned to Three r160 and GSAP 3.12.5; application gameplay remains on the main Three bundle.
- Promote a scene into the playable world only after translating its UI, adding loading/performance budgets, and connecting it to a tested route.
