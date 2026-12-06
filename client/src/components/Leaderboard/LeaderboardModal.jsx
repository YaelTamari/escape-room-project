import React, { useEffect, useRef } from 'react';
import Leaderboard from './Leaderboard';
import styles from './LeaderboardModal.module.css';
import Icon from '../Icon/Icon';

/**
 * "היכל התהילה" כחלון קופץ במרכז המסך, עם רקע כהה ומטושטש מאחור.
 * נסגר בכפתור ×, בכפתור "חזרה ללובי", ב-Esc, או בלחיצה על הרקע.
 * backLabel: הטקסט של כפתור הסגירה בתחתית · כל שאר ה-props עוברים כמו שהם ל-Leaderboard.
 */
const LeaderboardModal = ({ onClose, backLabel = 'חזרה ללובי', ...leaderboardProps }) => {
    const closeRef = useRef(null);
    const previouslyFocused = useRef(null);

    // מיקוד בכפתור הסגירה בפתיחה, והחזרת המיקוד לכפתור שפתח את החלון בסגירה
    useEffect(() => {
        previouslyFocused.current = document.activeElement;
        closeRef.current?.focus({ preventScroll: true });
        return () => previouslyFocused.current?.focus?.({ preventScroll: true });
    }, []);

    // Esc סוגר, והעמוד שמאחור לא נגלל בזמן שהחלון פתוח
    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', handleKey);
        // נעילת הגלילה ב-class מה-CSS Module (ולא style ישיר)
        document.body.classList.add(styles.bodyLocked);
        return () => {
            window.removeEventListener('keydown', handleKey);
            document.body.classList.remove(styles.bodyLocked);
        };
    }, [onClose]);

    return (
        <div
            className={styles.overlay}
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div role="dialog" aria-modal="true" aria-labelledby="hall-of-fame-title" className={styles.dialog}>
                <button
                    ref={closeRef}
                    type="button"
                    className={styles.close}
                    onClick={onClose}
                    aria-label="סגירת היכל התהילה"
                >
                    ×
                </button>
                <Leaderboard
                    {...leaderboardProps}
                    titleId="hall-of-fame-title"
                    scrollable
                    actions={
                        <button type="button" className={styles.back} onClick={onClose}>
                            <Icon name="castle" /> {backLabel}
                        </button>
                    }
                />
            </div>
        </div>
    );
};

export default LeaderboardModal;
