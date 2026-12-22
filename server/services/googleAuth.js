import { OAuth2Client } from 'google-auth-library';

// =====================================================================
// התחברות עם Google: בדיקת ה-ID Token שהדפדפן קיבל מ-Google Identity Services.
// ---------------------------------------------------------------------
// verifyIdToken של הספרייה הרשמית בודק: חתימה (מפתחות Google), מנפיק (accounts.google.com),
// קהל (audience = ה-Client ID שלנו) ותוקף (exp). כאן בודקים בנוסף שהאימייל מאומת אצל Google.
// השרת לעולם לא מאמין לאימייל או למזהה שהלקוח שולח בעצמו, רק למה שבתוך טוקן חתום.
// =====================================================================

export const googleClientId = () => (process.env.GOOGLE_CLIENT_ID || '').trim();

let client = null;
const getClient = () => (client ??= new OAuth2Client());

// מוחזר כאובייקט (ולא פונקציה בודדת), כדי שהבדיקות יוכלו להחליף את verify בתשובה מדומה
export const googleVerifier = {
    /** מחזיר { sub, email, emailVerified, name } או זורק שגיאה */
    verify: async (credential) => {
        const audience = googleClientId();
        if (!audience) throw Object.assign(new Error('GOOGLE_CLIENT_ID לא מוגדר'), { code: 'GOOGLE_NOT_CONFIGURED' });
        const ticket = await getClient().verifyIdToken({ idToken: credential, audience });
        const p = ticket.getPayload() || {};
        if (!['accounts.google.com', 'https://accounts.google.com'].includes(p.iss)) throw new Error('issuer לא תקין');
        return { sub: p.sub, email: p.email, emailVerified: p.email_verified === true, name: p.name || '' };
    }
};
