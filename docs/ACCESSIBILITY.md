# Accessibility Notes

The course build targets keyboard, reduced-motion and screen-reader-friendly interaction while keeping the stylized visual shell.

## Implemented

- Global visible `:focus-visible` outlines for links, buttons, inputs and focusable regions.
- A visible-on-focus skip link targets the focusable main landmark.
- Route changes update the browser title and announce the new page through a polite live region.
- Mobile navigation keeps visible labels, accessible names and 56 px-high targets.
- Help is available directly from the mobile header.
- Main 3D viewports expose a focus indicator and labeled canvas/role.
- The world map behaves as a modal dialog: focus enters the close control, Tab is trapped, Escape closes it, and focus returns to the opener.
- Chat messages use a polite live region; opening chat focuses the composer, and hide controls remain keyboard-reachable and visible on focus.
- Room decor and accessory placement provide directional/reset buttons as a non-drag alternative.
- Blocked identities are visible and reversible in Settings; blocking affects the first world scene bootstrap as well as later updates.
- Radix dialogs expose an accessible title and description; invalid companion names set `aria-invalid`, link the error text and recover focus.
- `prefers-reduced-motion` is respected by CSS, Home/Customize pet scenes, and the world camera/animation layer.
- Mobile movement controls meet the 44px touch-target requirement in the automated smoke.
- Account deletion requires explicit `DELETE` text confirmation.

## Manual Checks Before Public Beta

1. Complete Home, feeding, customization and World entry with a screen reader.
2. Verify focus order in the map, chat, nearby panel and Settings dialogs.
3. Test 200% browser zoom at 390x844 and 1440x1000.
4. Test keyboard-only movement and non-pointer access to the world map.
5. Test high-contrast and reduced-transparency settings on iOS/Android.
6. Verify every error toast is announced and actionable.

## Known Gaps

- No formal WCAG conformance statement or third-party audit.
- Scene Lab prototypes are visual experiments and do not claim full accessibility.
- Real iOS VoiceOver and Android TalkBack evidence is still required.
