import axios from 'axios';
import { API_URL } from '../config';
import { getAccessToken, refreshSession, tokenExpiresSoon, notifySessionLost } from '../auth/session';

const BASE_URL = API_URL;

// נתיבים שבהם 401 הוא תשובה רגילה (סיסמה שגויה, קישור לא תקף) ולא "החיבור פג"
const PUBLIC_AUTH = ['/auth/login', '/auth/register', '/auth/google', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'];
const isPublicAuth = (endpoint) => PUBLIC_AUTH.some((p) => endpoint === p || endpoint.startsWith(`${p}/`));

const send = (endpoint, method, data, options, token) => {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    const config = {
        method,
        url: `${BASE_URL}${endpoint}`,
        // ב-FormData הדפדפן קובע לבד את ה-Content-Type (כולל ה-boundary)
        headers: isFormData ? {} : { 'Content-Type': 'application/json' }
    };
    if (token) config.headers.Authorization = `Bearer ${token}`;
    if (data) config.data = data;
    if (options.onUploadProgress) {
        config.onUploadProgress = (event) => {
            if (event.total) options.onUploadProgress(Math.round((event.loaded / event.total) * 100));
        };
    }
    return axios(config);
};

// options.onUploadProgress: (percent) => void, להצגת התקדמות בהעלאת קבצים
export const apiClient = async (endpoint, method = 'GET', data = null, options = {}) => {
    const needsAuth = !isPublicAuth(endpoint);

    // טוקן הגישה קצר: אם פג (או עומד לפוג), מחדשים אותו לפני הבקשה, כדי שבקשה שמשנה נתונים לא תידחה באמצע
    let token = getAccessToken();
    if (needsAuth && token && tokenExpiresSoon(token)) {
        token = (await refreshSession())?.accessToken || null;
        if (!token) notifySessionLost();
    }

    try {
        const response = await send(endpoint, method, data, options, needsAuth ? token : null);
        return response.data;
    } catch (error) {
        if (error.response?.status === 401 && needsAuth) {
            // השרת דחה את הטוקן: מנסים לחדש פעם אחת
            const renewed = await refreshSession();
            if (!renewed) {
                notifySessionLost();
                throw error.response?.data || error;
            }
            // רק בקשת קריאה (GET) נשלחת שוב אוטומטית. בקשה שמשנה נתונים לא חוזרת לבד
            if (method.toUpperCase() === 'GET') {
                const retry = await send(endpoint, method, data, options, renewed.accessToken).catch((e) => { throw e.response?.data || e; });
                return retry.data;
            }
            throw { success: false, message: 'החיבור חודש. נסו את הפעולה שוב.' };
        }
        console.error(`API Error at ${endpoint}:`, error.response?.data || error.message);
        throw error.response?.data || error;
    }
};
