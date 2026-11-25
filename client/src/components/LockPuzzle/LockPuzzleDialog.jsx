import React, { useEffect, useRef, useState } from 'react';
import CodeLock from '../CodeLock/CodeLock';
import GemStone from '../GemStone/GemStone';
import { unlockElement, openElement } from '../../api/gameApi';
import { initialCode, SYMBOL_SET_LABELS, VARIANT_LABELS } from '../../utils/lockSymbols';
import { assetUrl } from '../../config';
import styles from './LockPuzzleDialog.module.css';

const OPEN_ANIMATION_MS = 1400;   // הזמן עד שהתוכן נחשף: אחרי שהקשת עלתה והאבק התפזר

const parseConfig = (config) => {
    if (!config) return {};
    if (typeof config === 'object') return config;
    try { return JSON.parse(config); } catch { return {}; }
};

/**
 * חלון מנעול הקודן בחדר.
 * element: האלמנט מהשרת (id, button_label, config, unlocked)
 * playSfx: מנגן צלילים (lockClick בכל סיבוב, wrong בטעות, lockOpen בפתיחה)
 * onUnlocked(id): מעדכן את החדר שהמנעול נפתח (האייקון בצד מתחלף)
 * onRevealScroll({ title, text }): תוכן מסוג מגילה נפתח במגילה הנפרשת הרגילה
 * onClose()
 */
const LockPuzzleDialog = ({ element, playSfx, onUnlocked, onRevealScroll, onClose }) => {
    const config = parseConfig(element.config);
    const variant = config.variant || 'cylinder';
    const symbolSet = config.symbolSet || 'digits';
    const length = config.length || 4;

    const [value, setValue] = useState(() => (variant === 'compass' ? [] : initialCode(symbolSet, length)));
    const [status, setStatus] = useState(element.unlocked ? 'open' : 'idle');   // idle → checking → opening → open
    const [shaking, setShaking] = useState(false);
    const [message, setMessage] = useState('');
    const [lockedFor, setLockedFor] = useState(0);   // שניות עד שהמנגנון משתחרר אחרי 10 ניסיונות
    const [reveal, setReveal] = useState(null);
    const closeRef = useRef(null);
    const timers = useRef([]);
    // onClose מגיע מההורה כפונקציה חדשה בכל רינדור. שומרים אותו ב-ref, כדי שה-effect ירוץ
    // רק פעם אחת (אחרת המיקוד היה "קופץ" לכפתור הסגירה בכל סיבוב של גלגל)
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        closeRef.current?.focus({ preventScroll: true });
        const handleKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
        window.addEventListener('keydown', handleKey);
        const pending = timers.current;
        return () => {
            window.removeEventListener('keydown', handleKey);
            pending.forEach(clearTimeout);
        };
    }, []);

    // מנעול שכבר נפתח: מביאים את התוכן מיד, בלי לבקש קוד שוב
    useEffect(() => {
        if (!element.unlocked) return;
        openElement(element.id)
            .then(res => showReveal(res.reveal))
            .catch(err => setMessage(err?.message || 'לא הצלחנו לפתוח את התוכן.'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [element.id]);

    // ספירה לאחור של נעילת המנגנון
    useEffect(() => {
        if (lockedFor <= 0) return undefined;
        const id = setTimeout(() => setLockedFor(s => s - 1), 1000);
        return () => clearTimeout(id);
    }, [lockedFor]);

    const showReveal = (data) => {
        if (!data) return;
        if (data.type === 'scroll') {
            onRevealScroll({ title: data.title || element.button_label, text: data.text });
            onClose();
            return;
        }
        setReveal(data);
    };

    const handleTry = async () => {
        if (status !== 'idle' || lockedFor > 0) return;
        if (value.length < length) {
            setMessage(`יש לקבוע עוד ${length - value.length} סמלים בחוגה`);
            return;
        }
        setStatus('checking');
        setMessage('');
        try {
            const res = await unlockElement(element.id, value);
            if (res.unlocked) {
                setStatus('opening');
                playSfx('lockOpen');
                onUnlocked(element.id);
                timers.current.push(setTimeout(() => {
                    setStatus('open');
                    showReveal(res.reveal);
                }, OPEN_ANIMATION_MS));
                return;
            }
            // קוד שגוי: רטט עדין, צליל עמום, והודעה מהשרת (כמה ניסיונות נותרו)
            setStatus('idle');
            setShaking(true);
            playSfx('wrong');
            setMessage(res.message);
            if (variant === 'compass') setValue([]);
        } catch (err) {
            setStatus('idle');
            if (err?.lockedOut) {
                setShaking(true);
                playSfx('wrong');
                setLockedFor(err.retryAfter || 60);
                setMessage('');
            } else {
                setMessage(err?.message || 'המנגנון לא מגיב. נסו שוב.');
            }
        }
    };

    const busy = status !== 'idle' || lockedFor > 0;

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-labelledby="lock-dialog-title" className={styles.dialog}>
                <GemStone tone={status === 'open' ? 'gold' : 'sapphire'} className={styles.gem} />
                <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="סגירה">×</button>

                <div className={styles.inner}>
                    <h2 id="lock-dialog-title" className={styles.title}>{element.button_label}</h2>
                    {status !== 'open' && (
                        <p className={styles.subtitle}>
                            {VARIANT_LABELS[variant]} · {SYMBOL_SET_LABELS[symbolSet]} · {length} סמלים
                        </p>
                    )}

                    <div className={styles.lockStage}>
                        <CodeLock
                            variant={variant}
                            symbolSet={symbolSet}
                            length={length}
                            value={value}
                            onChange={setValue}
                            onTurn={() => playSfx('lockClick')}
                            status={status === 'checking' ? 'idle' : status}
                            shaking={shaking}
                            onShakeEnd={() => setShaking(false)}
                            disabled={busy}
                        />
                    </div>

                    {status !== 'open' && status !== 'opening' && (
                        <>
                            <p className={styles.message} role="status" aria-live="polite">
                                {lockedFor > 0 ? `המנגנון נתקע מרוב ניסיונות. אפשר לנסות שוב בעוד ${lockedFor} שניות.` : message}
                            </p>
                            <button type="button" className={styles.tryButton} onClick={handleTry} disabled={busy}>
                                {status === 'checking' ? 'המנגנון מסתובב...' : 'נסה לפתוח 🗝️'}
                            </button>
                        </>
                    )}

                    {/* התוכן שנחשף (טקסט או תמונה). מגילה נפתחת במגילה הנפרשת */}
                    {status === 'open' && reveal && (
                        <div className={styles.reveal}>
                            {reveal.title && <h3 className={styles.revealTitle}>{reveal.title}</h3>}
                            {reveal.type === 'image' && reveal.imageUrl && (
                                <img src={assetUrl(reveal.imageUrl)} alt={reveal.title || element.button_label} className={styles.revealImage} />
                            )}
                            {reveal.text && <p className={styles.revealText}>{reveal.text}</p>}
                        </div>
                    )}
                    {status === 'open' && !reveal && message && <p className={styles.message}>{message}</p>}
                </div>
            </div>
        </div>
    );
};

export default LockPuzzleDialog;
