import { API_URL } from '../config';

// בדיקה שהשרת ער (Render בתוכנית החינמית "נרדם" אחרי 15 דקות בלי ביקורים).
// רק GET ל-/api/health: בקשה בטוחה שאפשר לחזור עליה. בקשות שמשנות נתונים לא נשלחות כאן שוב אף פעם.

// סטטוסים שמשמעותם "השרת עוד עולה" (ה-proxy של Render עונה לפני שהאפליקציה מוכנה)
const WAKING_STATUSES = new Set([502, 503, 504]);

// ניסיון אחד: 'ready' (השרת ענה, גם אם בשגיאה אחרת: זו לא בעיית שינה) או 'waking' (לא ענה / עוד עולה)
export const pingServer = async ({ timeoutMs, signal }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abortOuter = () => controller.abort();
    signal?.addEventListener('abort', abortOuter);
    try {
        const res = await fetch(`${API_URL}/health`, { cache: 'no-store', signal: controller.signal });
        return WAKING_STATUSES.has(res.status) ? 'waking' : 'ready';
    } catch {
        return 'waking';   // אין תשובה: רשת, timeout או שרת שעוד לא קם
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abortOuter);
    }
};

// המתנה לפי backoff מעריכי: 1, 2, 4, 8 שניות (לא יותר), עד מגבלת זמן כוללת.
// onAttempt: מדווח כמה זמן עבר, בשביל פס ההתקדמות. מחזיר true אם השרת ער, false אם נגמר הזמן.
export const waitForServer = async ({ deadlineMs = 120000, signal, onAttempt } = {}) => {
    const startedAt = Date.now();
    let delay = 1000;
    let attempt = 0;

    while (!signal?.aborted) {
        attempt += 1;
        // ניסיון ראשון קצר (רוב הזמן השרת ער ועונה מהר), אחר כך סבלנות לעלייה של Render
        const timeoutMs = attempt === 1 ? 6000 : 15000;
        if (await pingServer({ timeoutMs, signal }) === 'ready') return true;

        const elapsed = Date.now() - startedAt;
        onAttempt?.({ attempt, elapsed });
        if (elapsed + delay >= deadlineMs) return false;

        await new Promise((resolve) => {
            const t = setTimeout(resolve, delay);
            signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
        });
        delay = Math.min(delay * 2, 8000);
    }
    return false;
};
