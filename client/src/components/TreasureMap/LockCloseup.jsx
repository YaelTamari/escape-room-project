import React, { useEffect, useRef, useState } from 'react';
import { assetUrl } from '../../config';
import styles from './LockCloseup.module.css';
import Icon from '../Icon/Icon';

const LOCK_IMAGE = assetUrl('/assets/map-icons/lock-closeup.png');
const PRESS_MS = 420;   // הזמן של "לחיצה" על המנעול לפני שהקודן נפתח

/**
 * תקריב גדול של המנעול המעוטר (ליטושי 12ג-12ה): נפתח בלחיצה על תחנה נעולה במפה, לפני הקודן.
 * המנעול "נכנס" מקרוב בתנודה קלה. לחיצה עליו (או Enter) מפעילה נקישה, והקודן (LockPuzzleDialog) נפתח.
 *
 * title · hint · playSfx · onOpenKeypad() · onClose()
 */
const LockCloseup = ({ title, hint = '', playSfx, onOpenKeypad, onClose }) => {
    const [pressed, setPressed] = useState(false);
    const buttonRef = useRef(null);
    const dialogRef = useRef(null);
    const timer = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        buttonRef.current?.focus({ preventScroll: true });
        // Esc סוגר רק כשהתקריב הוא החלון העליון
        const handleKey = (e) => {
            if (e.key !== 'Escape') return;
            const dialogs = document.querySelectorAll('[aria-modal="true"]');
            if (dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current();
        };
        window.addEventListener('keydown', handleKey);
        return () => {
            window.removeEventListener('keydown', handleKey);
            clearTimeout(timer.current);
        };
    }, []);

    const press = () => {
        if (pressed) return;
        setPressed(true);
        playSfx?.('keyInsert');
        timer.current = setTimeout(onOpenKeypad, PRESS_MS);
    };

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="lock-closeup-title" className={styles.dialog}>
                <button type="button" className={styles.close} onClick={onClose} aria-label="חזרה למפה">×</button>
                <h2 id="lock-closeup-title" className={styles.title}>{title}</h2>
                {hint && <p className={styles.hint}><Icon name="hint" /> {hint}</p>}

                <button ref={buttonRef} type="button" className={`${styles.lockButton} ${pressed ? styles.pressed : ''}`}
                    onClick={press} aria-label="המנעול: לחצו להקשת הקוד">
                    <span className={styles.glow} aria-hidden="true" />
                    <img src={LOCK_IMAGE} alt="" className={styles.lockImage} draggable="false" />
                </button>

                <p className={styles.caption}>לחצו על המנעול להקשת הקוד</p>
            </div>
        </div>
    );
};

export default LockCloseup;
