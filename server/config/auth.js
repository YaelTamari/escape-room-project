import dotenv from 'dotenv';

dotenv.config({ quiet: true });

// המפתח לחתימת טוקנים נקרא רק מ-.env ולעולם לא נכתב בקוד.
// אם הוא חסר, השרת לא יעלה, כדי שלא נרוץ בטעות עם מפתח ריק או צפוי.
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET חסר או קצר מדי בקובץ server/.env (נדרשים לפחות 32 תווים)');
}

export const BCRYPT_ROUNDS = 10;

// ---------------------------------------------------------------------
// חיבור (V2): טוקן גישה קצר בזיכרון של הדפדפן + refresh token בעוגיית HttpOnly
// ---------------------------------------------------------------------
// טוקן הגישה (JWT) נשלח בכל בקשה בכותרת Authorization. הוא קצר, כי אי אפשר לבטל אותו לפני שפג.
export const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
// כמה זמן חי חיבור רגיל (בלי "זכור אותי"), ובכמה ימים עם "זכור אותי"
const positive = (value, fallback) => (Number(value) > 0 ? Number(value) : fallback);
export const SESSION_TTL_SECONDS = positive(process.env.SESSION_TTL_HOURS, 24) * 60 * 60;
export const REMEMBER_TTL_SECONDS = positive(process.env.REMEMBER_TTL_DAYS, 30) * 24 * 60 * 60;
// העוגייה נשלחת רק לנתיבי /api/auth (ולא לשאר ה-API), ו-JavaScript לא יכול לקרוא אותה
export const REFRESH_COOKIE = 'em_refresh';
export const REFRESH_COOKIE_PATH = '/api/auth';
// קישור איפוס סיסמה: 60 דקות, חד-פעמי
export const RESET_TOKEN_TTL_SECONDS = 60 * 60;
// טוקן ישן שהוצג שוב תוך הזמן הזה אחרי שהוחלף נחשב "מרוץ" בין שתי לשוניות, ולא גניבה
export const ROTATION_GRACE_SECONDS = 30;

export default JWT_SECRET;
