import { apiClient } from './apiClient';
import { authRequest, authRequestWithToken, setAccessToken } from '../auth/session';

// נתיבים שקובעים את עוגיית החיבור עוברים דרך authRequest (אותה כתובת של האתר, עם העוגייה).
// remember: "זכור אותי" (חיבור ל-30 יום). בלי: חיבור עד סגירת הדפדפן (ועד יום).

// identifier: שם משתמש או אימייל (השרת מזהה לפי @)
export const loginUser = (identifier, password, remember = false) => authRequest('/login', { identifier, password, remember });

// ההרשמה תמיד יוצרת שחקן. התפקיד נקבע בשרת בלבד.
// details: { full_name, username, email, phone, password, confirm_password }
export const registerUser = (details, remember = false) => authRequest('/register', { ...details, remember });

// credential: ה-ID Token ש-Google Identity Services החזיר. השרת בודק אותו מול Google
export const loginWithGoogle = (credential, remember = false) => authRequest('/google', { credential, remember });

// איפוס סיסמה
export const requestPasswordReset = (email) => authRequest('/forgot-password', { email });
export const checkResetToken = (token) => authRequest('/reset-password/check', { token });
export const resetPassword = ({ token, password, confirm_password }) => authRequest('/reset-password', { token, password, confirm_password });

// "האזור שלי"
export const getMyProfile = async () => apiClient('/auth/me');
export const updateMyProfile = async ({ full_name, email, phone }) => apiClient('/auth/me', 'PUT', { full_name, email, phone });
export const linkGoogleAccount = async (credential) => apiClient('/auth/google/link', 'POST', { credential });

// החלפת סיסמה: השרת מנתק את שאר המכשירים, ומחזיר למכשיר הזה טוקן ועוגייה חדשים
export const changeMyPassword = async ({ current_password, new_password, confirm_password }) => {
    const data = await authRequestWithToken('PUT', '/me/password', { current_password, new_password, confirm_password });
    if (data?.accessToken) setAccessToken(data.accessToken);
    return data;
};
