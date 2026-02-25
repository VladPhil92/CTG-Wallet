import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'logo-ctg.png', 'icons/*.png'],
      manifest: {
        name: 'CTG One Wallet',
        short_name: 'CTG Wallet',
        description: 'Tu billetera cripto para el ecosistema CTG One en Polygon',
        theme_color: '#040404',
        background_color: '#040404',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'es',
        icons: [
          { src: '/icons/icon-192.png',   sizes: '192x192',   type: 'image/png' },
          { src: '/icons/icon-512.png',   sizes: '512x512',   type: 'image/png' },
          { src: '/icons/icon-512.png',   sizes: '512x512',   type: 'image/png', purpose: 'any maskable' },
        ],
        categories: ['finance', 'crypto'],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/raw\.githubusercontent\.com\/trustwallet/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'token-logos',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: /^https:\/\/api\.coingecko\.com/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'price-data',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 5 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          web3: ['ethers'],
          state: ['zustand', '@tanstack/react-query'],
        },
      },
    },
  },
})
