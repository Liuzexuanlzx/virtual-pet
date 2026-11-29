import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'

const worldTarget = (() => {
  const configured = process.env.VITE_WORLD_SERVER_URL || 'ws://127.0.0.1:8787/world'
  try {
    return new URL(configured.replace(/^ws/, 'http')).origin
  } catch {
    return 'http://127.0.0.1:8787'
  }
})()

// https://vite.dev/config/
// cache-bust 5: refresh imported companions, dye zones and thumbnails
export default defineConfig({
  base: './',
  plugins: [inspectAttr(), react()],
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
