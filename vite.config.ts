import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { copyFile, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const worldTarget = (() => {
  const configured = process.env.VITE_WORLD_SERVER_URL || 'ws://127.0.0.1:8787/world'
  try {
    return new URL(configured.replace(/^ws/, 'http')).origin
  } catch {
    return 'http://127.0.0.1:8787'
  }
})()

const sceneArchiveFiles = new Map([
  ['index.html', 'outputs/pittura/index.html'],
  ['spring-art-studio.html', 'outputs/pittura/spring-art-studio.html'],
  ['summer-jacaranda-station.html', 'outputs/pittura/summer-jacaranda-station.html'],
  ['autumn-maple-island.html', 'outputs/pittura/autumn-maple-island.html'],
  ['desktop-pet-room.html', 'outputs/pittura/desktop-pet-room.html'],
  ['fluffy-mochi-studio.html', 'outputs/pittura/fluffy-mochi-studio.html'],
  ['winter-hot-spring.html', 'outputs/snow-night-hot-spring.html'],
  ['sakura-waterside-room.html', 'outputs/two_pets_place_1_sakura.html'],
])

const sceneVendorRoot = path.resolve(import.meta.dirname, 'node_modules/three160')
const gsapVendorRoot = path.resolve(import.meta.dirname, 'node_modules/gsap')
const sceneAddonDirectories = ['controls', 'environments', 'geometries', 'loaders', 'objects', 'postprocessing', 'shaders', 'utils']

function localizeSceneHtml(html: string, runtimeBase: string) {
  return html
    .replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js', `${runtimeBase}/three/build/three.module.js`)
    .replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/', `${runtimeBase}/three/examples/jsm/`)
    .replaceAll('https://cdn.jsdelivr.net/npm/gsap@3.12.5/index.js', `${runtimeBase}/gsap/index.js`)
    .replaceAll('https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js', `${runtimeBase}/gsap/dist/gsap.min.js`)
    .replace(/<link[^>]+https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g, '')
}

function contentTypeFor(filePath: string) {
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'text/javascript; charset=utf-8'
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8'
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8'
  if (filePath.endsWith('.wasm')) return 'application/wasm'
  return 'application/octet-stream'
}

function serveSceneArchivePlugin(): Plugin {
  return {
    name: 'serve-pittura-scene-archive',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const pathname = decodeURIComponent((request.url || '').split('?')[0])
        if (pathname.startsWith('/scene-vendor/')) {
          const relative = pathname.slice('/scene-vendor/'.length)
          const threeBuildRoot = path.join(sceneVendorRoot, 'build')
          const threeJsmRoot = path.join(sceneVendorRoot, 'examples', 'jsm')
          const candidates = [
            [threeBuildRoot, relative.replace(/^three\/build\//, '')],
            [threeJsmRoot, relative.replace(/^three\/examples\/jsm\//, '')],
            [gsapVendorRoot, relative.replace(/^gsap\//, '')],
          ]
          const match = candidates.find(([root, suffix]) => (
            (relative.startsWith('three/build/') && root === threeBuildRoot) ||
            (relative.startsWith('three/examples/jsm/') && root === threeJsmRoot) ||
            (relative.startsWith('gsap/') && root === gsapVendorRoot)
          ) && suffix && path.resolve(root, suffix).startsWith(`${path.resolve(root)}${path.sep}`))
          if (!match) {
            response.statusCode = 404
            response.end('Unknown scene runtime asset')
            return
          }
          const target = path.resolve(match[0], match[1])
          response.setHeader('content-type', contentTypeFor(target))
          createReadStream(target)
            .on('error', () => {
              if (!response.headersSent) response.statusCode = 404
              response.end('Missing scene runtime asset')
            })
            .pipe(response)
          return
        }
        if (!pathname.startsWith('/scene-prototypes/')) return next()
        const filename = pathname.slice('/scene-prototypes/'.length)
        const source = sceneArchiveFiles.get(filename)
        if (!source) {
          response.statusCode = 404
          response.end('Unknown scene prototype')
          return
        }
        response.setHeader('content-type', 'text/html; charset=utf-8')
        response.setHeader('cache-control', 'no-store')
        try {
          response.end(localizeSceneHtml(await readFile(path.resolve(import.meta.dirname, source), 'utf8'), '/scene-vendor'))
        } catch {
          response.statusCode = 500
          response.end('Could not load scene prototype')
        }
      })
    },
  }
}

function copySceneArchivePlugin(): Plugin {
  return {
    name: 'copy-pittura-scene-archive',
    apply: 'build',
    async closeBundle() {
      const output = path.resolve(import.meta.dirname, 'dist/pittura')
      await mkdir(output, { recursive: true })
      await cp(path.resolve(import.meta.dirname, 'outputs/pittura'), output, { recursive: true, force: true })
      await copyFile(path.resolve(import.meta.dirname, 'outputs/snow-night-hot-spring.html'), path.join(output, 'winter-hot-spring.html'))
      await copyFile(path.resolve(import.meta.dirname, 'outputs/two_pets_place_1_sakura.html'), path.join(output, 'sakura-waterside-room.html'))
      const vendorOutput = path.join(output, 'vendor')
      await rm(vendorOutput, { recursive: true, force: true })
      await mkdir(path.join(vendorOutput, 'three', 'build'), { recursive: true })
      await mkdir(path.join(vendorOutput, 'three', 'examples', 'jsm'), { recursive: true })
      await copyFile(path.join(sceneVendorRoot, 'build', 'three.module.js'), path.join(vendorOutput, 'three', 'build', 'three.module.js'))
      for (const directory of sceneAddonDirectories) {
        await cp(path.join(sceneVendorRoot, 'examples', 'jsm', directory), path.join(vendorOutput, 'three', 'examples', 'jsm', directory), { recursive: true, force: true })
      }
      await cp(gsapVendorRoot, path.join(vendorOutput, 'gsap'), { recursive: true, force: true })
      for (const file of await readdir(output)) {
        if (!file.endsWith('.html')) continue
        const filePath = path.join(output, file)
        await writeFile(filePath, localizeSceneHtml(await readFile(filePath, 'utf8'), './vendor'))
      }
    },
  }
}

// https://vite.dev/config/
// cache-bust 5: refresh imported companions, dye zones and thumbnails
export default defineConfig({
  base: './',
  plugins: [serveSceneArchivePlugin(), copySceneArchivePlugin(), react(), {
    name: 'virtual-pet-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8')
      const thumbs = readdirSync(new URL('./public/thumbs/', import.meta.url)).map(file => 'thumbs/' + file)
      const files = [...new Set(['index.html', ...Object.keys(bundle), ...thumbs])]
      const revision = createHash('sha256').update(worker + JSON.stringify(files)).digest('hex').slice(0, 16)
      this.emitFile({ type: 'asset', fileName: 'offline.js',
        source: `self.PET_CACHE = ${JSON.stringify('virtual-pet-offline-' + revision)}; self.PET_FILES = ${JSON.stringify(files)};\n${worker}` })
    },
  }],
  optimizeDeps: {
    entries: ['index.html'],
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/three/')) return 'vendor-three'
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router/')) return 'vendor-react'
          if (id.includes('/lucide-react/') || id.includes('/sonner/') || id.includes('/react-colorful/')) return 'vendor-ui'
          return undefined
        },
      },
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: worldTarget,
        changeOrigin: false,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
