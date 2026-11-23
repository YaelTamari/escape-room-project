import { apiClient } from './apiClient';

export const loginUser = async (username, password) => {
    return await apiClient('/auth/login', 'POST', { username, password });
};

// ההרשמה תמיד יוצרת שחקן. התפקיד נקבע בשרת בלבד.
export const registerUser = async (username, password) => {
    return await apiClient('/auth/register', 'POST', { username, password });
};
