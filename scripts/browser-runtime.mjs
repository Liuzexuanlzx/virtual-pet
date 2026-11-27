import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function chromePath() {
  const configured = process.env.CHROME_PATH || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  if (configured) return configured
  const candidates = []
  if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    )
  } else if (process.platform === 'win32') {
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
    for (const root of roots) {
      candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    }
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    )
  }
  const found = candidates.find(candidate => existsSync(candidate))
  if (!found) throw new Error(`No Chromium browser found. Set CHROME_PATH. Checked: ${candidates.join(', ')}`)
  return found
}

export function chromiumLaunchOptions(overrides = {}) {
  const { args = [], ...rest } = overrides
  const softwareWebGL = process.env.CI === 'true' || process.env.CHROMIUM_SOFTWARE_WEBGL === '1'
  const webglArgs = softwareWebGL
    ? ['--use-gl=angle', '--use-angle=swiftshader']
    : []
  return {
    headless: true,
    executablePath: chromePath(),
    ignoreDefaultArgs: ['--headless', '--no-startup-window'],
    args: [
      '--headless=new',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      ...webglArgs,
      ...args,
    ],
    ...rest,
  }
}

export function launchChromium(chromium, overrides = {}) {
  return chromium.launch(chromiumLaunchOptions(overrides))
}

export function pythonPath() {
  const configured = process.env.PYTHON_PATH
  if (configured) return configured
  const candidates = process.platform === 'win32' ? ['py', 'python'] : ['python3', 'python']
  for (const candidate of candidates) {
    const result = spawnSync(candidate, ['--version'], { stdio: 'ignore' })
    if (!result.error && result.status === 0) return candidate
  }
  return candidates[0]
}

export function tempPath(name) {
  return path.join(os.tmpdir(), name)
}
