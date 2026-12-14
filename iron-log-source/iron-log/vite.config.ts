import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  resolve: { alias: mode === 'codex' ? [{
    find: /^(?:\.\/|\.\.\/)lib\/supabase$/,
    replacement: fileURLToPath(new URL('./src/lib/supabase.preview.ts',import.meta.url)),
  }, {
    find: '../components/Trend',
    replacement: fileURLToPath(new URL('./src/components/Trend.preview.tsx',import.meta.url)),
  }] : [] },
  plugins: [react(), tailwindcss(), ...(mode === 'codex' ? [] : [VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icons/apple-touch-icon.png'],
    manifest: {
      id: '/', name: '力记 · 训练日志', short_name: '力记', description: '个人健身记录',
      lang: 'zh-CN', start_url: '/', scope: '/', display: 'standalone',
      background_color: '#141515', theme_color: '#141515',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,png,jpg,webp,webmanifest}'], navigateFallback: '/index.html', cleanupOutdatedCaches: true },
  })])],
  build: {
    target: ['es2022', 'safari16.4'], outDir: mode === 'codex' ? 'dist-codex' : 'dist',
    modulePreload: mode !== 'codex',
  },
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
}))
