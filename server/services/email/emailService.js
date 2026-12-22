// =====================================================================
// שליחת מיילים דרך Resend (https://resend.com), ב-HTTP API, בלי חבילה נוספת.
// ---------------------------------------------------------------------
// משתני סביבה: RESEND_API_KEY, EMAIL_FROM (למשל "EscapeMaster <no-reply@your-domain>").
// בלי RESEND_API_KEY: המייל לא נשלח, ונרשמת אזהרה ביומן (בלי תוכן המייל, ובלי קישורים או טוקנים).
// =====================================================================

const RESEND_URL = 'https://api.resend.com/emails';

export const isEmailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

// מוחזר כאובייקט, כדי שהבדיקות יוכלו להחליף את send ולבדוק מה "נשלח"
export const emailService = {
    /** שולח מייל. זורק שגיאה אם הספק החזיר שגיאה. מחזיר { id } או { skipped: true } */
    send: async ({ to, subject, html, text }) => {
        if (!isEmailConfigured()) {
            console.warn(`[email] לא נשלח (RESEND_API_KEY / EMAIL_FROM לא מוגדרים): "${subject}"`);
            return { skipped: true };
        }
        const res = await fetch(RESEND_URL, {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text }),
            signal: AbortSignal.timeout(10000)
        });
        if (!res.ok) {
            // רק הסטטוס והודעת הספק, בלי תוכן המייל
            const detail = await res.json().catch(() => ({}));
            throw new Error(`Resend החזיר ${res.status}: ${detail?.message || detail?.name || 'שגיאה'}`);
        }
        const data = await res.json().catch(() => ({}));
        return { id: data.id };
    }
};
