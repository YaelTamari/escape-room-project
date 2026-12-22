import axios from 'axios';
import { AUTH_API_URL } from '../config';

// =====================================================================
// החיבור בדפדפן (V2)
// ---------------------------------------------------------------------
// * טוקן הגישה (JWT קצר, כ-15 דקות) נשמר רק בזיכרון של הדף, ולא ב-localStorage:
//   סקריפט זר שהצליח לרוץ באתר לא יוכל לקרוא אותו מהאחסון. רענון הדף מוחק אותו.
// * ה-refresh token נמצא בעוגיית HttpOnly ששם השרת. JavaScript לא רואה אותה בכלל.
//   הדפדפן שולח אותה לבד לנתיבי /api/auth, ומהם מקבלים טוקן גישה חדש.
// * באתר החי /api/auth עובר דרך ה-proxy של Vercel (vercel.json), כך שהעוגייה שייכת לכתובת האתר עצמו
//   (first-party). Safari ודפדפנים אחרים חוסמים עוגיות של אתר אחר (onrender.com).
// =====================================================================

let accessToken = null;
let refreshPromise = null;
const listeners = new Set();

export const getAccessToken = () => accessToken;
export const setAccessToken = (token) => { accessToken = token || null; };

// הודעה לשאר הלשוניות (התחברות / יציאה), כדי שכולן יהיו באותו מצב
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('escapemaster-auth') : null;
export const broadcastAuth = (type) => channel?.postMessage({ type });
export const onAuthBroadcast = (handler) => {
    if (!channel) return () => {};
    const listener = (event) => handler(event.data?.type);
    channel.addEventListener('message', listener);
    return () => channel.removeEventListener('message', listener);
};

// מי שמאזין (AuthContext) מקבל הודעה כשהחיבור אבד, כדי לעבור למסך הכניסה
export const onSessionLost = (handler) => { listeners.add(handler); return () => listeners.delete(handler); };
export const notifySessionLost = () => { accessToken = null; listeners.forEach((h) => h()); };

// קריאה לנתיב /api/auth עם העוגייה (withCredentials: גם כשהשרת בכתובת אחרת, בפיתוח בלי proxy)
export const authRequest = async (path, body) => {
    try {
        const res = await axios.post(`${AUTH_API_URL}${path}`, body ?? {}, { withCredentials: true });
        return res.data;
    } catch (error) {
        throw error.response?.data || { message: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.' };
    }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const doRefresh = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const data = await authRequest('/refresh');
            setAccessToken(data.accessToken);
            return data;
        } catch (err) {
            // 'stale': לשונית אחרת רעננה באותו רגע וקיבלה עוגייה חדשה. מנסים פעם אחת נוספת, עם העוגייה החדשה
            if (err?.code === 'stale' && attempt === 0) { await sleep(300); continue; }
            setAccessToken(null);
            return null;
        }
    }
    return null;
};

/**
 * מחדש את טוקן הגישה בעזרת העוגייה. מחזיר { accessToken, user } או null (אין חיבור).
 * רק רענון אחד בכל רגע: בדף הזה (promise משותף), ובין לשוניות (Web Locks), כי כל רענון מחליף את העוגייה.
 */
export const refreshSession = () => {
    if (!refreshPromise) {
        const run = typeof navigator !== 'undefined' && navigator.locks
            ? () => navigator.locks.request('escapemaster-refresh', doRefresh)
            : doRefresh;
        refreshPromise = run().finally(() => { refreshPromise = null; });
    }
    return refreshPromise;
};

// האם הטוקן עומד לפוג (בעוד פחות מ-30 שניות). רק קריאת exp, בלי לסמוך עליו לשום החלטת אבטחה
export const tokenExpiresSoon = (token = accessToken) => {
    if (!token) return true;
    try {
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        return !payload.exp || payload.exp * 1000 - Date.now() < 30000;
    } catch {
        return true;
    }
};

// ניקוי שאריות מהגרסה הקודמת, ששמרה את הטוקן ואת המשתמש ב-localStorage
export const clearLegacyStorage = () => {
    try {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    } catch { /* אחסון חסום: אין מה לנקות */ }
};

// בקשה לנתיב /api/auth שדורשת גם משתמש מחובר (טוקן) וגם את העוגייה (החלפת סיסמה מחדשת את החיבור)
export const authRequestWithToken = async (method, path, body) => {
    if (tokenExpiresSoon()) await refreshSession();
    try {
        const res = await axios({
            method, url: `${AUTH_API_URL}${path}`, data: body ?? {}, withCredentials: true,
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
        });
        return res.data;
    } catch (error) {
        throw error.response?.data || { message: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.' };
    }
};
