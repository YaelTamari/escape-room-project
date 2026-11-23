import { apiClient } from './apiClient';

// ניהול משתמשים (מנהלים בלבד)
export const getAllUsers = async () => {
    return await apiClient('/users');
};

export const updateUserRole = async (userId, role) => {
    return await apiClient(`/users/${userId}/role`, 'PATCH', { role });
};
