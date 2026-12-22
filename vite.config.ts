import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function manualChunkName(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined

  if (
    id.includes('/react/') ||
    id.includes('/react-dom/') ||
    id.includes('/react-router-dom/')
  ) {
    return 'vendor-react'
  }

  if (
    id.includes('/ethers/') ||
    id.includes('/viem/') ||
    id.includes('/@privy-io/')
  ) {
    return 'vendor-web3'
  }

  if (id.includes('/zustand/') || id.includes('/@tanstack/react-query/')) {
    return 'vendor-data'
  }

  if (id.includes('/recharts/')) return 'vendor-charts'

  return undefined
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.png', 'logo-ctg.png', 'icons/*.png'],
      manifest: {
        id: '/?source=pwa',
        name: 'CTG One Wallet',
        short_name: 'CTG Wallet',
        description: 'Billetera unificada de CTG One para web, PWA y móvil.',
        theme_color: '#031B2E',
        background_color: '#031B2E',
        display: 'standalone',
        orientation: 'portrait-primary',
        scope: '/',
        start_url: '/',
        lang: 'es-CO',
        categories: ['finance', 'business', 'productivity'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        importScripts: ['security-sw-refresh.js'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/wallet') ||
              url.pathname.startsWith('/api/auth') ||
              url.pathname.startsWith('/api/investment'),
            handler: 'NetworkOnly',
            options: { cacheName: 'ctg-sensitive-network-only' },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: [
      {
        find: /^@\/hooks\/useCanonicalWalletIdentityLink$/,
        replacement: fileURLToPath(new URL('./src/hooks/useCanonicalWalletIdentityLinkV4.ts', import.meta.url)),
      },
      {
        find: /^@\/components\/CanonicalWalletIdentityGate$/,
        replacement: fileURLToPath(new URL('./src/components/CanonicalWalletIdentityGateV2.tsx', import.meta.url)),
      },
      {
        find: '@',
        replacement: fileURLToPath(new URL('./src', import.meta.url)),
      },
    ],
  },
  server: {
    port: 3000,
    host: true,
    strictPort: true,
  },
  preview: {
    port: 3000,
    host: true,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: manualChunkName,
      },
    },
  },
})
