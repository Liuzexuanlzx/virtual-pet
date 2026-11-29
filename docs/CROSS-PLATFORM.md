# Windows, macOS and Mobile Support

Virtual Pet is a browser application, not a native Windows/macOS/iOS/Android binary. One build runs on every supported modern browser, while the Node.js server handles accounts, cloud saves, world presence and WebSocket traffic.

## Supported Surfaces

| Surface | Supported runtime | Evidence |
|---|---|---|
| Windows 10/11 | Current Chrome or Edge; Node.js 20.19+ for local development | Windows GitHub Actions build and repository verification |
| macOS | Current Safari, Chrome or Edge; Node.js 20.19+ for local development | macOS GitHub Actions build and local Playwright runs |
| iPhone/iPad | Modern Safari with WebGL2; iOS 16+ recommended | Responsive mobile layout, safe-area handling and touch-control smoke test |
| Android | Modern Chrome or Edge with WebGL2 | Responsive mobile layout, safe-area handling and touch-control smoke test |

The default mobile quality profile caps the render pixel ratio at 1.25, uses a 0.9 adaptive starting scale, limits shadows to 512 px, and disables Bloom and sharpening. Desktop Auto/Detail/Performance modes remain unchanged.

## Run On Windows Or macOS

Requirements:

- Node.js 20.19 or newer.
- npm.
- A current Chromium-based browser for browser smoke tests. Set `CHROME_PATH` when Chrome is installed in a non-standard location.

```bash
npm ci
npm run dev:world
```

Then open `http://127.0.0.1:3000/`.

The launcher uses `process.execPath` rather than a POSIX shell, so the same command works in PowerShell, Windows Terminal, macOS Terminal and zsh.

## Run On A Phone Over Wi-Fi

Start the LAN profile on the computer:

```bash
npm run dev:world:lan
```

Keep the phone and computer on the same private network, then open the `Phone URL` printed by the launcher, for example:

```text
http://192.168.1.25:3000/
```

Windows may show a firewall prompt. Allow Node.js only on private networks. The development client rewrites a configured loopback world URL to the current page hostname, so a phone does not accidentally connect to its own `127.0.0.1`.

For authenticated LAN testing, add the phone origin to `AUTH_ALLOWED_ORIGINS`, for example `http://192.168.1.25:3000`. Guest play does not require this.

## Production Build

```bash
npm run build
```

Deploy `dist/` to an HTTPS static host and run `server/world-server.mjs` as a persistent service. Configure `VITE_WORLD_SERVER_URL=wss://world.example.com/world` when the static client and world server use different hosts.

## Mobile Controls

- Hold the on-screen direction pad to move.
- Tap the green Jump button to leap; Space performs the same jump on a desktop keyboard.
- Drag on the world canvas to look around.
- Use the bottom-right utilities for nearby companions, map and chat.
- Open the compact top-right tools menu for weather, camera, sound, actions, photo mode and help.
- The layout respects `safe-area-inset-*` values on notched phones and keeps transient toasts above bottom controls.

## Verification

```bash
npm run validate:assets
npm run lint
npm run build
npm run smoke:mobile
```

`smoke:mobile` checks a `390x844` viewport, touch-target sizes, horizontal overflow, mobile world tools, rendering budgets and an actual movement event. CI uses software WebGL on Linux with:

```bash
CHROMIUM_SOFTWARE_WEBGL=1 npm run smoke:mobile
```

If a browser cannot create a WebGL context, Home previews and decorative backdrops show a readable fallback, and the World displays an actionable message instead of rendering a blank page.
