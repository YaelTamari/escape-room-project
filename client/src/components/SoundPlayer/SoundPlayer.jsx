import React, { useCallback, useEffect, useRef, useState } from 'react';
import audioEngine from '../../services/audioEngine';
import { assetUrl } from '../../config';
import styles from './SoundPlayer.module.css';

const BARS = 28;

/**
 * נגן וינטג' ("תיבת נגינה", 12ה): קופסת עץ עם לוחית פליז, ו"גלי קול זהובים" שקופצים לפי העוצמה בפועל.
 * בזמן הניגון פסקול החדר והתקתוק מושתקים (audioEngine.duck), וחוזרים בהדרגה בסוף.
 * title · url: כתובת קובץ השמע (יחסית לשרת) · onClose
 * bedUrl (אופציונלי): מנגינת רקע שמתנגנת מתחת להקלטה בעוצמה 0.22, עם fade in/out
 */
const SoundPlayer = ({ title, url, bedUrl, onClose }) => {
    const [status, setStatus] = useState('loading');     // loading → playing → ended | error
    const bufferRef = useRef(null);
    const bedRef = useRef(null);
    const barsRef = useRef(null);
    const frameRef = useRef(0);
    const closeRef = useRef(null);
    const dialogRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    // הגלים: בכל פריים קוראים את העוצמה מהמנתח ומעבירים אותה לכל עמודה כמשתנה CSS (--level)
    const animate = useCallback(() => {
        const bars = barsRef.current?.children;
        if (bars) {
            const levels = audioEngine.voiceLevels(BARS);
            for (let i = 0; i < bars.length; i++) bars[i].style.setProperty('--level', levels[i].toFixed(3));
        }
        frameRef.current = requestAnimationFrame(animate);
    }, []);

    const play = useCallback(() => {
        if (!bufferRef.current) return;
        audioEngine.playVoice(bufferRef.current, { onEnded: () => setStatus('ended'), bed: bedRef.current });
        setStatus('playing');
    }, []);

    const stop = () => {
        audioEngine.stopVoice();
        setStatus('ended');
    };

    // טעינה וניגון מיד בפתיחה. ביציאה: עוצרים את ההקלטה ואת הגלים (והפסקול חוזר לעוצמה רגילה)
    useEffect(() => {
        let cancelled = false;
        audioEngine.unlock();
        // מנגינת הרקע נטענת במקביל. אם היא לא נטענה, ההקלטה מתנגנת בלעדיה
        const bedLoad = bedUrl ? audioEngine.loadVoice(assetUrl(bedUrl)).catch(() => null) : Promise.resolve(null);
        Promise.all([audioEngine.loadVoice(assetUrl(url)), bedLoad])
            .then(([buffer, bedBuffer]) => {
                if (cancelled) return;
                bufferRef.current = buffer;
                bedRef.current = bedBuffer;
                play();
            })
            .catch(() => { if (!cancelled) setStatus('error'); });
        frameRef.current = requestAnimationFrame(animate);
        return () => {
            cancelled = true;
            cancelAnimationFrame(frameRef.current);
            audioEngine.stopVoice();
        };
    }, [url, bedUrl, play, animate]);

    // מיקוד בכפתור הסגירה, ו-Esc רק כשזה החלון העליון
    useEffect(() => {
        closeRef.current?.focus({ preventScroll: true });
        const handleKey = (e) => {
            if (e.key !== 'Escape') return;
            const dialogs = document.querySelectorAll('[aria-modal="true"]');
            if (dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    const statusText = {
        loading: 'מכוון את המיתרים...',
        playing: '♪ מתנגן',
        ended: 'המנגינה נגמרה',
        error: 'לא הצלחנו לנגן את ההקלטה'
    }[status];

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="sound-player-title" className={styles.box}>
                <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="סגירת הנגן">×</button>

                {/* לוחית פליז עם הכותרת */}
                <div className={styles.plate}>
                    <h2 id="sound-player-title" className={styles.title}>{title || 'תיבת נגינה'}</h2>
                </div>

                {/* גלי הקול: עמודות זהב בתוך שקע כהה */}
                <div className={`${styles.stage} ${status === 'playing' ? styles.live : ''}`} aria-hidden="true">
                    <div ref={barsRef} className={styles.bars}>
                        {Array.from({ length: BARS }, (_, i) => <span key={i} className={styles.bar} />)}
                    </div>
                </div>

                <p className={styles.status} role="status" aria-live="polite">{statusText}</p>

                <div className={styles.actions}>
                    {status === 'playing' ? (
                        <button type="button" className={styles.button} onClick={stop}>■ עצירה</button>
                    ) : (
                        <button type="button" className={styles.button} onClick={play} disabled={status === 'loading' || status === 'error'}>
                            ↻ השמעה חוזרת
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default SoundPlayer;
