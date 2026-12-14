import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Relative base so the app also works from a sub-folder (e.g. GitHub Pages).
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Snacktime',
        short_name: 'Snacktime',
        description: 'Calorie and macro tracker for two',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        // The manifest takes one colour (Android splash screen); index.html sets
        // the status bar per light/dark mode.
        background_color: '#050505',
        theme_color: '#050505',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app itself (including the ~1 MB barcode scanner engine and the fonts)
        // so it opens instantly and the scanner works on a weak connection.
        globPatterns: ['**/*.{js,css,html,png,svg,wasm,woff2}'],
        // Only precache the Latin font files. The browser fetches the other
        // alphabets on demand, which for Dutch/English food names is never.
        globIgnores: ['**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
})
