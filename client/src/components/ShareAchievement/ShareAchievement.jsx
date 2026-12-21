import React, { useEffect, useId, useRef, useState } from 'react';
import Icon from '../Icon/Icon';
import styles from './ShareAchievement.module.css';

// הכתובת הציבורית של האתר (client/.env: VITE_SITE_URL). בלי הגדרה: הכתובת שבה האתר פתוח עכשיו
const SITE_URL = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/+$/, '');

/** העתקה ללוח. גיבוי (execCommand) כש-navigator.clipboard לא קיים (http, דפדפן ישן) או נכשל (חלון לא בפוקוס) */
const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // למשל כשהחלון לא בפוקוס או שאין הרשאה: ממשיכים לדרך הישנה
        }
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = styles.offscreen;
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copy failed');
};

/**
 * כפתור זהב "שתף הישג": פותח שורת אפשרויות - וואטסאפ, העתקת קישור, ובטלפון גם שיתוף של המערכת.
 * הקישור מוביל לדף הבית, ושם תגי Open Graph (index.html) מציגים תמונה וכותרת בתצוגה המקדימה.
 *
 * message: טקסט ההישג (למשל "פיצחתי את החדר ... עם 3 כוכבים!") · className: עיצוב חיצוני (רוחב וכו')
 */
const ShareAchievement = ({ message, className = '' }) => {
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState('');
    const menuId = useId();
    const timerRef = useRef(null);
    const fullText = `${message}\nבואו לנסות גם: ${SITE_URL}`;
    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    useEffect(() => () => clearTimeout(timerRef.current), []);

    const flash = (text) => {
        setStatus(text);
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setStatus(''), 2600);
    };

    const handleCopy = async () => {
        try {
            await copyText(fullText);
            flash('ההישג והקישור הועתקו ✓');
        } catch {
            flash(`לא הצלחנו להעתיק. הקישור: ${SITE_URL}`);
        }
    };

    const handleNative = async () => {
        try {
            await navigator.share({ title: 'EscapeMaster', text: message, url: `${SITE_URL}/` });
        } catch {
            // השחקן סגר את חלון השיתוף - אין מה לעשות
        }
    };

    return (
        <div className={`${styles.share} ${className}`}>
            <button type="button" className={styles.shareButton} onClick={() => setOpen(o => !o)}
                aria-expanded={open} aria-controls={menuId}>
                <Icon name="sparkles" /> שתף הישג
            </button>

            {open && (
                <div id={menuId} className={styles.options} role="group" aria-label="אפשרויות שיתוף">
                    <a className={`${styles.option} ${styles.whatsapp}`}
                        href={`https://wa.me/?text=${encodeURIComponent(fullText)}`}
                        target="_blank" rel="noopener noreferrer">
                        <span className={styles.waMark} aria-hidden="true">✆</span> וואטסאפ
                    </a>
                    <button type="button" className={styles.option} onClick={handleCopy}>
                        <Icon name="scroll" /> העתקת קישור
                    </button>
                    {canNativeShare && (
                        <button type="button" className={styles.option} onClick={handleNative}>
                            <Icon name="map" /> עוד…
                        </button>
                    )}
                </div>
            )}
            <p className={styles.status} role="status" aria-live="polite">{status}</p>
        </div>
    );
};

export default ShareAchievement;
