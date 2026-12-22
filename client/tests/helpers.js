// עוזר לבדיקות הלקוח, בלי חבילות נוספות: Vite (שכבר מותקן) טוען את הקוד האמיתי של src, כולל JSX,
// CSS Modules ו-import.meta.env, ו-react-dom/server מצייר קומפוננטות ל-HTML.
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

// ערוץ בין לשוניות פתוח משאיר את Node רץ אחרי הבדיקות, ואין כאן לשוניות נוספות
delete globalThis.BroadcastChannel;

/** env: ערכי VITE_* לבדיקה (לא נקראים מקובץ .env, כדי שהתוצאה לא תהיה תלויה במחשב) */
export const startVite = (env = {}) => createServer({
    configFile: false,
    envFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    // גרסת ה-ESM של הנתב, כמו בדפדפן (גרסת ה-CommonJS שלו לא נטענת כאן)
    ssr: { noExternal: ['react-router-dom', 'react-router'], resolve: { conditions: ['module-sync', 'module'] } },
    optimizeDeps: { noDiscovery: true, include: [] },
    define: Object.fromEntries(Object.entries(env).map(([k, v]) => [`import.meta.env.${k}`, JSON.stringify(v)])),
    plugins: [react()]
});
