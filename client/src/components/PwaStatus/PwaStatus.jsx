import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import styles from './PwaStatus.module.css';

// כל כמה זמן בודקים אם יש גרסה חדשה של האתר (בנוסף לבדיקה בכל טעינה)
const UPDATE_CHECK_MS = 60 * 60 * 1000;

/**
 * הודעות קטנות של האפליקציה המותקנת:
 * 1. גרסה חדשה זמינה: השחקנית בוחרת מתי לעדכן. באמצע חדר ההודעה מחכה ליציאה מהחדר,
 *    כדי שעדכון לא יקטע שלב עם שעון.
 * 2. אין חיבור לאינטרנט: הסבר במקום שגיאות שרת לא ברורות.
 */
const PwaStatus = () => {
    const { pathname } = useLocation();
    const inGame = pathname.startsWith('/play/');
    const [online, setOnline] = useState(() => navigator.onLine);
    const [later, setLater] = useState(false);

    const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
        onRegisteredSW(swUrl, registration) {
            if (!registration) return;
            setInterval(() => {
                if (navigator.onLine) registration.update().catch(() => {});
            }, UPDATE_CHECK_MS);
        }
    });

    useEffect(() => {
        const up = () => setOnline(true);
        const down = () => setOnline(false);
        window.addEventListener('online', up);
        window.addEventListener('offline', down);
        return () => {
            window.removeEventListener('online', up);
            window.removeEventListener('offline', down);
        };
    }, []);

    // "אחר כך" נזכר שוב בכניסה הבאה ללובי
    useEffect(() => { if (pathname === '/lobby') setLater(false); }, [pathname]);

    const showUpdate = needRefresh && !inGame && !later;

    return (
        <div className={styles.stack} aria-live="polite">
            {!online && (
                <div className={`${styles.toast} ${styles.offline}`} role="status">
                    <span className={styles.dot} aria-hidden="true" />
                    אין חיבור לאינטרנט. המשחק ימשיך כשהחיבור יחזור.
                </div>
            )}

            {showUpdate && (
                <div className={styles.toast} role="status">
                    <span>✨ גרסה חדשה של המשחק מוכנה.</span>
                    <div className={styles.actions}>
                        <button type="button" className={styles.primary} onClick={() => updateServiceWorker(true)}>עדכון עכשיו</button>
                        <button type="button" className={styles.secondary} onClick={() => setLater(true)}>אחר כך</button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PwaStatus;
