import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import JWT_SECRET, {
    ACCESS_TOKEN_TTL, SESSION_TTL_SECONDS, REMEMBER_TTL_SECONDS,
    REFRESH_COOKIE, REFRESH_COOKIE_PATH, ROTATION_GRACE_SECONDS
} from '../config/auth.js';
import SessionModel from '../models/sessionModel.js';
import { withTransaction } from '../utils/withTransaction.js';

// =====================================================================
// חיבור שנשמר: refresh token בעוגיית HttpOnly + טוקן גישה קצר (JWT)
// ---------------------------------------------------------------------
// * הדפדפן מקבל את ה-refresh token רק בעוגייה: HttpOnly (JavaScript לא רואה אותה), Secure באתר האמיתי,
//   SameSite=Strict (לא נשלחת מאתר זר), ו-Path=/api/auth (לא נשלחת לשאר ה-API).
// * כל רענון מחליף את הטוקן בחדש (rotation). טוקן ישן שמוצג שוב = סימן לגניבה, וכל החיבור (family) נחסם.
// * "זכור אותי": עוגייה שנשמרת 30 יום. בלי: עוגיית session (נמחקת כשסוגרים את הדפדפן) והחיבור פג אחרי יום.
// =====================================================================

const newToken = () => crypto.randomBytes(32).toString('base64url');
export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

// iat (זמן ההנפקה) נשמר בשניות שלמות, ו-password_changed_at באלפיות שנייה. verifyToken דוחה טוקן עם
// iat <= זמן ההחלפה. טוקן שמונפק אחרי ההחלפה, גם באותה שנייה, מקבל iat של השנייה הבאה ולכן עובר.
const issuedAfter = (changedAt) => {
    const now = Math.floor(Date.now() / 1000);
    if (!changedAt) return now;
    return Math.max(now, Math.floor(new Date(changedAt).getTime() / 1000) + 1);
};

export const signAccessToken = (user) => jwt.sign(
    { id: user.id, role: user.role, iat: issuedAfter(user.password_changed_at) },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL }
);

// Secure רק ב-HTTPS (באתר האמיתי). מקומית (http://localhost) עוגייה Secure לא הייתה נשמרת
const cookieSecure = (req) => req.secure || process.env.NODE_ENV === 'production';

const setRefreshCookie = (req, res, token, remember, ttlSeconds) => {
    res.cookie(REFRESH_COOKIE, token, {
        httpOnly: true,
        secure: cookieSecure(req),
        sameSite: 'strict',
        path: REFRESH_COOKIE_PATH,
        ...(remember ? { maxAge: ttlSeconds * 1000 } : {})   // בלי maxAge: עוגיית session
    });
};

export const clearRefreshCookie = (req, res) => {
    res.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: cookieSecure(req), sameSite: 'strict', path: REFRESH_COOKIE_PATH });
};

// קריאת העוגייה בלי חבילת cookie-parser (פענוח פשוט של הכותרת)
export const readRefreshCookie = (req) => {
    const header = req.headers.cookie || '';
    for (const part of header.split(';')) {
        const eq = part.indexOf('=');
        if (eq > 0 && part.slice(0, eq).trim() === REFRESH_COOKIE) {
            try { return decodeURIComponent(part.slice(eq + 1).trim()); } catch { return null; }
        }
    }
    return null;
};

// חיבור חדש (התחברות / הרשמה / Google): שורה ב-DB + עוגייה + טוקן גישה
export const startSession = async (req, res, user, { remember = false } = {}) => {
    const token = newToken();
    const ttlSeconds = remember ? REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
    await SessionModel.purgeOldForUser(user.id).catch(() => {});
    await SessionModel.create({
        userId: user.id,
        familyId: crypto.randomBytes(16).toString('hex'),
        tokenHash: hashToken(token),
        remember,
        ttlSeconds,
        userAgent: req.headers['user-agent']
    });
    setRefreshCookie(req, res, token, remember, ttlSeconds);
    return signAccessToken(user);
};

/**
 * רענון: מחליף את ה-refresh token בחדש ומחזיר { userId } או { error }.
 * error: 'missing' | 'invalid' | 'expired' | 'revoked' | 'stale' (מרוץ בין לשוניות) | 'reused' (חשד לגניבה)
 */
export const rotateSession = async (req, res) => {
    const token = readRefreshCookie(req);
    if (!token) return { error: 'missing' };

    const result = await withTransaction(async (conn) => {
        const session = await SessionModel.findByHashForUpdate(conn, hashToken(token));
        if (!session) return { error: 'invalid' };
        if (session.revoked_at) return { error: 'revoked' };
        if (!Number(session.alive)) return { error: 'expired' };

        if (session.rotated_at) {
            // הטוקן כבר הוחלף. מעט אחרי ההחלפה: כנראה לשונית שנייה ששלחה באותו רגע. אחרת: מישהו העתיק אותו
            if (Number(session.seconds_since_rotation) <= ROTATION_GRACE_SECONDS) return { error: 'stale' };
            await SessionModel.revokeFamily(session.family_id, conn);
            return { error: 'reused' };
        }

        const next = newToken();
        await SessionModel.markRotated(conn, session.id);
        await SessionModel.createRotated(conn, session, hashToken(next), req.headers['user-agent']);
        const secondsLeft = Math.max(1, Math.floor((new Date(session.expires_at).getTime() - Date.now()) / 1000));
        return { userId: session.user_id, next, remember: !!session.remember, secondsLeft };
    });

    if (result.error) return result;
    setRefreshCookie(req, res, result.next, result.remember, result.secondsLeft);
    return { userId: result.userId };
};

// יציאה: מבטלים את כל המשפחה של החיבור הזה (רק המכשיר הזה), ומוחקים את העוגייה
export const endSession = async (req, res) => {
    const token = readRefreshCookie(req);
    if (token) {
        await withTransaction(async (conn) => {
            const session = await SessionModel.findByHashForUpdate(conn, hashToken(token));
            if (session) await SessionModel.revokeFamily(session.family_id, conn);
        });
    }
    clearRefreshCookie(req, res);
};

// הגנת CSRF לנתיבים שמשתמשים בעוגייה: בקשה מדפדפן חייבת להגיע מכתובת האתר שלנו.
// (בנוסף ל-SameSite=Strict.) בפיתוח, בלי CLIENT_ORIGIN, אין בדיקה. בקשה בלי Origin (לא מדפדפן) עוברת.
export const requireSameOrigin = (req, res, next) => {
    const allowed = (process.env.CLIENT_ORIGIN || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
    const origin = req.headers.origin;
    if (!allowed.length || !origin || allowed.includes(origin)) return next();
    return res.status(403).json({ success: false, message: 'בקשה ממקור לא מורשה.' });
};
