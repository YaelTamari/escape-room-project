import React, { useState, useEffect, useCallback } from 'react';
import { AuthContext } from './auth';
import {
    setAccessToken, refreshSession, authRequest, onSessionLost, onAuthBroadcast, broadcastAuth, clearLegacyStorage
} from '../auth/session';

/**
 * מצב ההתחברות. המשתמש וטוקן הגישה נשמרים בזיכרון בלבד.
 * בטעינת האתר: בקשת refresh אחת. אם יש עוגיית חיבור תקפה ("זכור אותי" או חיבור פתוח), נכנסים בלי סיסמה.
 */
export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    const restore = useCallback(async () => {
        const data = await refreshSession();
        setUser(data?.user || null);
        return data;
    }, []);

    useEffect(() => {
        clearLegacyStorage();
        restore().finally(() => setLoading(false));

        // החיבור אבד (העוגייה פגה / בוטלה): חוזרים למסך הכניסה
        const offLost = onSessionLost(() => setUser(null));
        // לשונית אחרת התחברה או יצאה
        const offBroadcast = onAuthBroadcast((type) => {
            if (type === 'logout') { setAccessToken(null); setUser(null); }
            if (type === 'login') restore();
        });
        return () => { offLost(); offBroadcast(); };
    }, [restore]);

    const authenticate = (userData, token) => {
        if (!userData || !token) {
            console.error('שגיאה: השרת לא החזיר משתמש או טוקן');
            return;
        }
        setAccessToken(token);
        setUser(userData);
        broadcastAuth('login');
    };

    const updatePoints = (pointsToAdd) => {
        setUser(prev => (prev ? { ...prev, points: (prev.points || 0) + pointsToAdd } : prev));
    };

    // עדכון פרטי המשתמש אחרי עריכה ב"האזור שלי" (שם, אימייל, טלפון), בלי התחברות מחדש
    const updateUser = (patch) => {
        setUser(prev => (prev ? { ...prev, ...patch } : prev));
    };

    // יציאה: השרת מבטל את החיבור ומוחק את העוגייה. גם אם השרת לא זמין, בדפדפן יוצאים מיד
    const logout = async () => {
        setAccessToken(null);
        setUser(null);
        broadcastAuth('logout');
        await authRequest('/logout').catch(() => {});
    };

    return (
        <AuthContext.Provider value={{ user, authenticate, logout, loading, updatePoints, updateUser }}>
            {children}
        </AuthContext.Provider>
    );
};
