import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: {
    host: true,
    port: 5173,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['retro-icon.svg'],
      manifest: {
        name: 'GrooveBox — Retro YT Music Player',
        short_name: 'GrooveBox',
        description: 'Pemutar musik retro 70-an yang terhubung dengan playlist YouTube Music',
        theme_color: '#F6E6C2',
        background_color: '#F6E6C2',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: 'retro-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
})
