import axios from 'axios';
import { API_URL } from '../config';

const BASE_URL = API_URL;

export const apiClient = async (endpoint, method = 'GET', data = null) => {
    const token = localStorage.getItem('token');

    const config = {
        method: method, // GET, POST, PUT, DELETE
        url: `${BASE_URL}${endpoint}`, 
        headers: {
            'Content-Type': 'application/json'
        }
    };

    if (token) {
        config.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data) {
        config.data = data;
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