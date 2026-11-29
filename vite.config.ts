import { createReadStream } from 'node:fs'
import { copyFile, cp, mkdir } from 'node:fs/promises'
import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'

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
  ['winter-hot-spring.html', 'outputs/snow-night-hot-spring.html'],
  ['sakura-waterside-room.html', 'outputs/two_pets_place_1_sakura.html'],
])

function serveSceneArchivePlugin(): Plugin {
  return {
    name: 'serve-pittura-scene-archive',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = decodeURIComponent((request.url || '').split('?')[0])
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
        createReadStream(path.resolve(__dirname, source))
          .on('error', () => {
            if (!response.headersSent) response.statusCode = 500
            response.end('Could not load scene prototype')
          })
          .pipe(response)
      })
    },
  }
}

function copySceneArchivePlugin(): Plugin {
  return {
    name: 'copy-pittura-scene-archive',
    apply: 'build',
    async closeBundle() {
      const output = path.resolve(__dirname, 'dist/pittura')
      await mkdir(output, { recursive: true })
      await cp(path.resolve(__dirname, 'outputs/pittura'), output, { recursive: true, force: true })
      await copyFile(path.resolve(__dirname, 'outputs/snow-night-hot-spring.html'), path.join(output, 'winter-hot-spring.html'))
      await copyFile(path.resolve(__dirname, 'outputs/two_pets_place_1_sakura.html'), path.join(output, 'sakura-waterside-room.html'))
    },
  }
}

// https://vite.dev/config/
// cache-bust 5: refresh imported companions, dye zones and thumbnails
export default defineConfig({
  base: './',
  plugins: [serveSceneArchivePlugin(), copySceneArchivePlugin(), inspectAttr(), react()],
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
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
