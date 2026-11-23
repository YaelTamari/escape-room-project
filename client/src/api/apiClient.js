import axios from 'axios';
import { API_URL } from '../config';

const BASE_URL = API_URL;

// options.onUploadProgress: (percent) => void, להצגת התקדמות בהעלאת קבצים
export const apiClient = async (endpoint, method = 'GET', data = null, options = {}) => {
    const token = localStorage.getItem('token');
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;

    const config = {
        method: method, // GET, POST, PUT, PATCH, DELETE
        url: `${BASE_URL}${endpoint}`,
        // ב-FormData הדפדפן קובע לבד את ה-Content-Type (כולל ה-boundary)
        headers: isFormData ? {} : { 'Content-Type': 'application/json' }
    };

    if (token) {
        config.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data) {
        config.data = data;
    }

    if (options.onUploadProgress) {
        config.onUploadProgress = (event) => {
            if (event.total) options.onUploadProgress(Math.round((event.loaded / event.total) * 100));
        };
    }
    try {
        const response = await axios(config);
        return response.data; 
    } catch (error) {
        console.error(`API Error at ${endpoint}:`, error.response?.data || error.message);

        // טוקן פג או לא תקף: מנקים את ההתחברות ושולחים למסך הכניסה.
        // נתיבי /auth לא נכללים, כי שם 401 פירושו פשוט "סיסמה שגויה".
        if (error.response?.status === 401 && !endpoint.startsWith('/auth/')) {
            localStorage.removeItem('user');
            localStorage.removeItem('token');
            window.location.replace('/login');
        }


        throw error.response?.data || error;
    }
};