import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // הכתובת הציבורית של האתר (למשל https://escapemaster.co.il), בשביל תגי Open Graph ב-index.html.
  // וואטסאפ ופייסבוק דורשים כתובת מלאה לתמונת השיתוף. בפיתוח: הכתובת המקומית.
  const siteUrl = (env.VITE_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '')

  return {
    plugins: [
      react(),
      {
        name: 'site-url-in-html',
        transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl)
      }
    ],
  }
})
