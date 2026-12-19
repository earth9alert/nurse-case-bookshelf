import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Hover styles only for devices with a real pointer. On phones and iPads a tap leaves the
 * element "hovered", so lifts and colour changes used to stick until the next tap elsewhere.
 * Each rule with :hover is moved into @media (hover: hover); its other selectors stay as they are.
 */
const hoverOnlyWithPointer = {
  postcssPlugin: 'hover-only-with-pointer',
  Rule(rule: any, { AtRule }: any) {
    if (!rule.selector.includes(':hover')) return
    for (let p = rule.parent; p; p = p.parent) {
      if (p.type === 'atrule' && (/hover/.test(p.params) || /keyframes$/.test(p.name))) return
    }
    const hover = rule.selectors.filter((sel: string) => sel.includes(':hover'))
    const rest = rule.selectors.filter((sel: string) => !sel.includes(':hover'))
    const media = new AtRule({ name: 'media', params: '(hover: hover)' })
    media.append(rule.clone({ selectors: hover }))
    if (rest.length) {
      rule.selectors = rest
      rule.after(media)
    } else rule.replaceWith(media)
  },
}

export default defineConfig({
  css: { postcss: { plugins: [hoverOnlyWithPointer] } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // updates are applied from main.tsx only when nothing unsaved is open
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'ห้องสมุดของน้องสมาย',
        short_name: 'สมาย OR',
        description: 'คู่มืออ่านก่อนเข้าเคสสำหรับพยาบาลห้องผ่าตัด',
        theme_color: '#f4f6f9',
        background_color: '#f4f6f9',
        display: 'standalone',
        orientation: 'any', // iPad is used in both portrait and landscape
        start_url: '/',
        lang: 'th',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Full-bleed artwork with the book inside the safe zone, so it also works when masked
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache all assets for offline use
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Shift reminders: shows push messages and opens the app when one is tapped
        importScripts: ['push-sw.js'],
        // The push routes are answered by the server (api/), not by the app
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Case and instrument photos (private bucket, signed links): keep them for offline
            // use. The link's token changes each week, so the cache key leaves it out.
            // Cleared on sign-out (utils/account.ts, PHOTO_CACHE).
            urlPattern: /\/storage\/v1\/object\/sign\/case-images\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'case-photos',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
              plugins: [
                {
                  cacheKeyWillBeUsed: async ({ request }) => {
                    const url = new URL(request.url)
                    url.search = ''
                    return url.href
                  },
                },
              ],
            },
          },
          {
            // Cache Google Fonts
            urlPattern: /^https:\/\/fonts\.googleapis\.com/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
})
