# Real-Device Acceptance

The automated suite proves responsive Chromium emulation, not physical device safety or thermal behavior. Real-device evidence remains an operator requirement before a public-beta claim.

## Automated Emulation

Start the app with the normal `npm run dev:world` command, then run:

```bash
DEVICE_ACCEPTANCE_URL=http://127.0.0.1:3000/world npm run acceptance:devices
```

The script checks:

- iPhone and Android portrait viewports;
- a 44 px minimum Jump target;
- WebGL world-canvas coverage;
- landscape rotation without a canvas taller than the viewport;
- open-map focus, zoom and three layer filters;
- focus-return rendering after a background/focus transition.

If `FIREFOX_EXECUTABLE_PATH` or `WEBKIT_EXECUTABLE_PATH` points to a Playwright-compatible browser, the same desktop checks also run there. Chromium emulation must never be reported as Safari or real Android evidence.

## Operator Evidence File

After physical testing, create a JSON file outside source control containing at least:

```json
{
  "testedAt": "2026-12-01T00:00:00.000Z",
  "operator": "name",
  "devices": [
    {
      "browser": "iOS Safari",
      "device": "iPhone 15",
      "osVersion": "iOS 19",
      "browserVersion": "Safari 19",
      "checks": {
        "touch": true,
        "orientation": true,
        "backgroundResume": true,
        "thermal": true,
        "memory": true
      },
      "notes": "30-minute session; no crash, reconnect succeeded after network loss."
    },
    {
      "browser": "Android Chrome",
      "device": "Pixel 8",
      "osVersion": "Android 16",
      "browserVersion": "Chrome 140",
      "checks": {
        "touch": true,
        "orientation": true,
        "backgroundResume": true,
        "thermal": true,
        "memory": true
      },
      "notes": "30-minute session; retained the same zone and challenge after backgrounding."
    },
    {
      "browser": "Firefox",
      "device": "Desktop reference",
      "osVersion": "macOS",
      "browserVersion": "Firefox 140",
      "checks": {
        "touch": false,
        "orientation": true,
        "backgroundResume": true,
        "thermal": true,
        "memory": true
      },
      "notes": "Desktop engine compatibility."
    },
    {
      "browser": "WebKit",
      "device": "Desktop reference",
      "osVersion": "macOS",
      "browserVersion": "Safari 19",
      "checks": {
        "touch": false,
        "orientation": true,
        "backgroundResume": true,
        "thermal": true,
        "memory": true
      },
      "notes": "Desktop engine compatibility."
    }
  ]
}
```

The verifier requires touch plus every other check for iOS Safari and Android Chrome. Desktop Firefox/WebKit entries may set `touch: false`; all remaining checks are still required.

Verify and archive it with:

```bash
DEVICE_EVIDENCE_PATH=/secure/evidence/virtual-pet-devices.json npm run acceptance:devices
```

## Manual Session Script

1. Join with a guest nickname, rotate portrait/landscape twice, jump, move, open map, zoom, drag, toggle each filter and set a waypoint.
2. Background the browser for 60 seconds, return, confirm the same identity/zone/view and verify reconnect.
3. Lose Wi-Fi for 30 seconds, restore it and complete one chat plus one pet interaction.
4. Run activity, weather change and multiplayer with a second device for 30 minutes.
5. Record FPS trend, memory pressure, device temperature, crashes, background-audio behavior and any keyboard/safe-area obstruction.
6. Repeat on iPhone Safari and Android Chrome. Run Firefox and WebKit desktop engine regression before release.

## Evidence Retention

Keep the generated JSON report, device screenshots or screen recording, app commit SHA, world-server release value, and notes attached to the release ticket. Do not mark a device pass from emulation alone.
