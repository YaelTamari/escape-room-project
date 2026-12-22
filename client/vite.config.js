import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import process from 'node:process'

// צבע המותג: כחול-לילה. משמש ל-theme_color, לרקע מסך הפתיחה של מערכת ההפעלה ולאייקונים עם רקע
const BRAND_BG = '#0b0f19'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // הכתובת הציבורית של האתר (למשל https://escapemaster.co.il), בשביל תגי Open Graph ב-index.html.
  // וואטסאפ ופייסבוק דורשים כתובת מלאה לתמונת השיתוף. בפיתוח: הכתובת המקומית.
  const siteUrl = (env.VITE_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '')

  // נתיבי ההתחברות (/api/auth) עוברים דרך הכתובת של האתר עצמו, כמו ב-Vercel (vercel.json),
  // כדי שעוגיית החיבור תהיה first-party. בפיתוח ובתצוגה המקומית (preview) Vite מעביר אותם לשרת
  const authProxy = {
    '/api/auth': { target: (env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, ''), changeOrigin: true }
  }

  return {
    server: { proxy: authProxy },
    preview: { proxy: authProxy },
    plugins: [
      react(),
      {
        name: 'site-url-in-html',
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl)
      },

      // PWA: manifest + Service Worker (Workbox).
      // registerType 'prompt': גרסה חדשה לא מחליפה את האפליקציה באמצע משחק. השחקנית רואה הודעה ובוחרת מתי לעדכן
      // (components/PwaStatus). injectRegister: false, כי הרישום נעשה בקוד שלנו (virtual:pwa-register/react).
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeManifestIcons: false,   // האייקונים כבר נכללים ב-globPatterns (בלי כפילויות במטמון)
        manifest: {
          id: '/',
          name: 'EscapeMaster — חדרי בריחה',
          short_name: 'EscapeMaster',
          description: 'חדרי בריחה מקוונים: פתרו חידות, אספו כוכבים ופתחו את השער.',
          lang: 'he',
          dir: 'rtl',
          start_url: '/lobby',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: BRAND_BG,
          theme_color: BRAND_BG,
          categories: ['games', 'entertainment', 'education'],
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          // מעטפת האפליקציה בלבד: הקוד, העיצוב, האייקונים ורקע היער. נשמרים מראש, כך שהאתר נפתח מהר וגם בלי רשת.
          globPatterns: ['**/*.{js,css,html,ico,png,webp,woff2,svg}', 'backdrop/*.jpg'],
          // רקע ההתחברות (2 גדלים): נטען רק במסך ההתחברות, ורק הגודל המתאים
          globIgnores: ['backdrop/login*.webp'],
          // כל ניווט (רענון של /lobby, קישור ישיר לחדר) מקבל את index.html מהמטמון
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          // בכוונה אין כאן כלל ל-API (שרת Render): התחברות, התקדמות ותשובות תמיד מהרשת, אף פעם לא מהמטמון.
          // בקשות POST בכלל לא נשמרות ב-Workbox. רק הפונטים של Google נשמרים, כי הם קבועים וציבוריים.
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'google-fonts-css' }
            },
            {
              urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-files',
                cacheableResponse: { statuses: [0, 200] },
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 }
              }
            }
          ]
        }
      })
    ],
  }
})
