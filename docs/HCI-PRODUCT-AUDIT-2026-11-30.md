# HCI and Product Audit — 2026-11-30

## Scope

This audit reviewed every user-facing route and the supporting account, save, multiplayer and asset-lab systems:

- `/` Home and care
- `/customize` companion customization
- `/world` entry, shared world, social tools, activities and pet travel
- `/memories` memory and diary flow
- `/settings` account, cloud save, comfort preferences, quality and local data
- `/help` onboarding guidance
- `/scene-lab` and `/scene-lab/:sceneId` visual prototypes
- `/model-lab` mouth assets and repository asset map

It combines a source review, browser interaction checks, repository tests, and a focused review of HCI research and platform design guidance. It is not a substitute for moderated usability testing, assistive-technology testing, or real-device thermal testing.

## Research Evidence

| Source | Relevant finding | Product implication |
|---|---|---|
| [Nielsen Norman Group, 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) | Status visibility, user control, consistency, error prevention, recognition over recall and recoverable errors remain core interface checks. | Keep state near the control, preserve undo/cancel paths, label icon-only actions, and announce route changes. |
| [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | Show core actions first and move advanced or rare options to a clearly signposted secondary layer. | Keep ordinary play simple; put developer labs, advanced quality controls and deep asset information behind explicit secondary entry points. |
| [NN/g, Recognition and Recall](https://www.nngroup.com/articles/recognition-and-recall/) | Recognition is easier than remembering hidden commands or icon meanings. | Show labels in mobile navigation and keep action menus textual rather than relying only on pictograms. |
| [Apple HIG, Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding) | Teach through interaction, prefer context-specific tips, keep onboarding brief and optional, and postpone nonessential setup. | The first-day checklist is compacted on mobile and remains an in-context, non-blocking path rather than a modal tutorial. |
| [Apple HIG, Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback) | Match interruption level to importance, use multimodal feedback, and explain why a command cannot run. | Status stays near controls; destructive actions receive explicit dialogs; disabled states include explanatory copy. |
| [Apple HIG, Loading](https://developer.apple.com/design/human-interface-guidelines/loading) | Show meaningful content immediately, communicate ongoing work, and avoid blank waiting states. | Scene Viewer now displays a themed loading state until its frame is ready. |
| [WCAG 2.2, Bypass Blocks and Page Titled](https://www.w3.org/TR/WCAG22/) | Repeated navigation must be bypassable and each page needs a descriptive title. | Added a skip link, `main` focus target, route-specific browser titles and polite route announcements. |
| [WCAG 2.2, Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) | A non-dragging alternative is required for functions that otherwise depend on dragging. | Added direction and reset controls for accessory and room-item positioning. |
| [WCAG 2.2, Target Size and Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | Interactive targets need adequate size, and keyboard focus must remain visible. | Mobile navigation now has 56 px-high targets, visible labels, accessible names and a persistent focus outline. |
| [Press A to Jump: Design Strategies for Video Game Learnability, CHI 2022](https://doi.org/10.1145/3491102.3517685) | Learnability extends beyond one tutorial screen: games use repeatable visual cues, safe experimentation and reusable teaching patterns. | Keep control hints available during play; retain immediate preview before saving customization. |
| [User Onboarding in Virtual Reality, CHI 2023](https://doi.org/10.1145/3544548.3581211) | Immersive onboarding is difficult because users must learn unusual objects, hardware and controls while isolated from familiar context. | Keep entry guidance local to the relevant action and avoid teaching all systems at once. |
| [Audio Matters Too, CHI 2022](https://doi.org/10.1145/3491102.3501848) | Audial customization can reinforce avatar identification and autonomy, although visual choice remains stronger. | Future customization can add optional pet sounds or voice previews instead of relying only on visual appearance. |
| [The Illusion of Increased Customization, CHI 2024](https://doi.org/10.1145/3613904.3642655) | Framing choices as a creative process can increase perceived customization even when the option set is unchanged. | The customization flow now pairs direct manipulation with explicit creative steps: species, color, part dye, accessory and personality. |
| [Let's Face It, CHI 2023](https://doi.org/10.1145/3544548.3580707) | Eye and mouth movement improve social presence; combined verbal and nonverbal cues are strongest. | Keep emotes, gaze, speaking labels and visible pet actions synchronized; avoid audio-only social signals. |
| [Self-Disclosure in Social Virtual Reality, CHI 2025](https://doi.org/10.1145/3706598.3713213) | Privacy concerns and permeable social boundaries reduce disclosure; salient nonverbal expression is still limited. | Safety controls must be visible before abuse, not buried after entering a conversation. The World help now explains hide, report and petting permissions. |
| [Beyond Being Real, CHI 2022](https://doi.org/10.1145/3491102.3517706) | Beyond-real interaction is useful only when plausibility, control and adaptation remain understandable. | Teleports and remote corrections should stay explicit and should not silently break spatial expectations. |
| [The Impact of Latency on Navigation, CHI 2022](https://doi.org/10.1145/3491102.3517660) | Latency measurably harms first-person navigation performance and quality of experience. | Keep prediction/reconciliation and local feedback while preserving server correction and movement bounds. |
| [Reducing Cognitive Load with a Multimodal Interface, CHI 2022](https://doi.org/10.1145/3491102.3502062) | Synergistic multimodal interfaces can reduce cognitive load and improve perceived usability. | Use text plus visual status, live regions and touch controls rather than one modality alone. |
| [I Don't Usually Listen, I Read, CHI 2022](https://doi.org/10.1145/3491102.3517480) | Different learners benefit from different feedback modes; visual nonverbal feedback was broadly effective. | Important outcomes must remain understandable without audio and without reading a long message. |
| [A Game of Dark Patterns, CHI EA 2022](https://doi.org/10.1145/3491101.3519837) | Engagement mechanics can become exploitative when teams optimize attention without ethical constraints. | Do not add streaks, loss aversion, artificial scarcity or paywalls without a reviewed player-value case. |
| [Trust System in Social VR, CSCW 2024](https://doi.org/10.1007/s10606-024-09498-7) | Visible trust hierarchy can create stereotyping, exclusion and distrust when implementation is opaque. | Avoid public reputation ranks; moderation actions should be evidence-based and explainable. |
| [Avatar Customization and Group Inclusion, CSCW 2023](https://doi.org/10.1145/3584931.3606992) | Avatar choices and perceptions can shape inclusion in shared virtual spaces. | Preserve identity continuity between Home and World, including species, color, accessories and companion name. |
| [Bi-3D, UIST 2021](https://doi.org/10.1145/3472749.3474741) | Direct 3D manipulation benefits from complementary input rather than one overloaded gesture. | Keep drag for fluent users and add explicit directional controls for precise or non-drag interaction. |

## Functional Verification Matrix

| Area | Small functions checked | Evidence |
|---|---|---|
| Home and care | Feed three foods, rest/wake, energy and fullness, decorate, add/move/remove/undo, room theme, progressive first-day guide, discovery summary | `smoke:save`, `smoke:onboarding`, `smoke:room-theme`, `smoke:home-controls`, `smoke:ui-nav` |
| Customization | Species, whole-pet color, per-part dye, solid/gradient modes, hex entry, accessory tint and position, size, four personality axes, validation focus, save/cancel/undo | `smoke:home-controls`, `smoke:ui-nav` |
| Memories | Empty state, memory cards, diary dialog, 500-character note, persistence | `smoke:home-controls`, `smoke:trail` |
| Settings | Quiet mode, reduced motion, quality modes, export, import, local delete, account panel, blocked-player visibility and unblock | `smoke:save`, `smoke:auth`, `smoke:account`, `smoke:quality`, `smoke:home-controls` |
| Help and navigation | Desktop/mobile navigation, Help entry, route titles, route announcements, skip link, mobile labels, target size and shortcut reference | `smoke:ui-nav` |
| World entry | Guest name, reserved staff-name rejection, account-required behavior, WebSocket readiness | `smoke:onboarding`, `smoke:account`, `smoke:accessibility` |
| World play | Walk/run/jump, first/third person, map, travel, nearby, chat, block/report, pet/play/wave, emotes, weather, seats, 4K capture, progressive controls tour | `smoke:world`, `smoke:mobile`, `smoke:coach`, `smoke:audio`, `smoke:accessibility`, scene smokes |
| Pet travel | Follow, free exploration, collision bounds, map locator, beacon, run-back without teleport | `smoke:pet-adventure` |
| Shared multiplayer | Presence deltas, remote motion, chat, emotes, speed correction, tickets, reconnect policy | `smoke:ws`, `smoke:movement`, `smoke:ws-policy`, `smoke:auth` |
| Scene Lab | Seven prototypes, local Three/GSAP, iframe loading state, full-screen return path | `smoke:scenes`, `check:runtime` |
| Model Lab | Ten mouth assets, one WebGL viewport, GLB loading, mobile layout | `smoke:mouths` |

## Changes Implemented In This Pass

- Added dynamic page titles and route announcements.
- Added a visible-on-focus skip link and focusable main landmark.
- Added explicit accessible names and visible labels to mobile navigation.
- Raised mobile navigation targets to 56 px and exposed Help in the mobile header.
- Added a compact two-column first-day guide layout on phones.
- Changed mobile onboarding to one current objective with the full checklist available through progressive disclosure.
- Added direction and reset controls for accessory and room-item positioning.
- Newly added room decor is selected immediately so its non-drag controls are discoverable.
- Added accessible descriptions to every Radix dialog that lacked one.
- Added `aria-invalid`, linked error text and focus recovery for companion-name validation.
- Added accessible labels/state to customization part, gradient and color-slot controls.
- Focus now moves to the chat composer when chat opens.
- Scene Viewer now shows a themed loading state and reports `aria-busy`.
- Corrected the inaccurate Settings copy claiming the world had no audio.
- Added explicit safety guidance to the World help panel.
- Extracted blocked-player storage into a shared local safety module and added blocked-player review/unblock controls in Settings.
- Added a progressive in-world controls tour for movement, camera, map and social interaction.
- Added controls-tour progress persistence, skip/resume and replay actions from Help.
- Replaced brittle multiplayer waits with event-driven assertions.
- Added `smoke:ui-nav`, `smoke:home-controls` and `smoke:coach` to CI coverage.

## Remaining Prioritized Work

### P0 — required before public multiplayer

1. Build an operator moderation queue, mute/kick/ban controls, appeal path and retention policy.
2. Execute managed Postgres backup/restore, failover and release rollback drills.
3. Add server-authoritative collision and prediction reconciliation.
4. Complete real iPhone Safari, Android Chrome and WebKit testing.
5. Run repeated 30-minute memory, thermal and reconnect soak tests.

### P1 — highest product-value next steps

1. Add optional audio-based companion identity previews to customization using the existing synthesized audio system.
2. Expand the social safety panel with mute, report status and local moderation history.
3. Add a command palette for returning desktop users beyond the static shortcut reference.
4. Add cross-device continuity checks for customization, room editor state and memories.
5. Add an accessibility pass with VoiceOver and NVDA on Home, World map, chat and customization.

### P2 — later depth

1. Authored per-species animation and exploration personalities.
2. Richer world navigation graph, slopes, terrain contact and furniture interaction.
3. Authored seasonal events without attention-exploiting streak mechanics.
4. Quantitative usability testing with first-time and returning players.

## Guardrails

- Do not hide critical state behind icon-only controls.
- Do not use drag as the only path for a task.
- Do not use public trust ranks as a substitute for moderation.
- Do not add engagement mechanics that rely on loss aversion, artificial scarcity or hidden costs.
- Do not ship new animation without reduced-motion behavior.
- Do not add a new 3D lab without proving a single visible WebGL viewport per route.
