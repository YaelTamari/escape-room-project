import { apiClient } from './apiClient';

// identifier: שם משתמש או אימייל (השרת מזהה לפי @)
export const loginUser = async (identifier, password) => {
    return await apiClient('/auth/login', 'POST', { identifier, password });
};

// ההרשמה תמיד יוצרת שחקן. התפקיד נקבע בשרת בלבד.
// details: { full_name, username, email, phone, password, confirm_password }
export const registerUser = async (details) => {
    return await apiClient('/auth/register', 'POST', details);
};

// "האזור שלי"
export const getMyProfile = async () => apiClient('/auth/me');
export const updateMyProfile = async ({ full_name, email, phone }) => apiClient('/auth/me', 'PUT', { full_name, email, phone });
export const changeMyPassword = async ({ current_password, new_password, confirm_password }) =>
    apiClient('/auth/me/password', 'PUT', { current_password, new_password, confirm_password });
