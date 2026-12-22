import React, { useCallback, useEffect, useRef, useState } from 'react';
import emblem from '../../assets/brand/emblem.webp';
import { waitForServer } from '../../utils/serverWake';
import { useCssVariables } from '../../hooks/useCssVariables';
import styles from './ServerGate.module.css';

// אחרי כמה זמן בלי תשובה מציגים מסך פתיחה, ואחרי כמה זמן מסבירים שהשרת "מתעורר"
const SPLASH_AFTER_MS = 400;
const WAKING_AFTER_MS = 2500;
// זמן העלייה הצפוי של Render, רק בשביל פס ההתקדמות (הפס לא מגיע ל-100% לפני שהשרת באמת ענה)
const EXPECTED_WAKE_MS = 50000;

/**
 * שער הפתיחה של האפליקציה: בודק שהשרת ער לפני שמציגים את המשחק.
 * - השרת ער (רוב הפעמים): האפליקציה עולה מיד, בלי מסך ביניים.
 * - השרת ישן ב-Render: מסך ממותג עם שעון חול וגלגלי שיניים, והודעה שהשרת מתעורר.
 * - לא ענה אחרי כשתי דקות: הודעה וכפתור "נסה שוב". לא ממשיכים לנסות בלי סוף.
 * רק /api/health נבדק כאן. שגיאות אחרות (התחברות, 404, באגים) לא מציגות את המסך הזה.
 */
const ServerGate = ({ children }) => {
    const [phase, setPhase] = useState('checking');   // checking | ready | failed
    const [elapsed, setElapsed] = useState(0);
    const [round, setRound] = useState(0);             // "נסה שוב" מתחיל סבב בדיקות חדש
    const startRef = useRef(Date.now());

    useEffect(() => {
        const controller = new AbortController();
        startRef.current = Date.now();
        setPhase('checking');
        setElapsed(0);

        // שעון לתצוגה בלבד (פס ההתקדמות והחלפת הטקסט)
        const tick = setInterval(() => setElapsed(Date.now() - startRef.current), 250);

        waitForServer({ signal: controller.signal }).then((ok) => {
            if (controller.signal.aborted) return;
            setPhase(ok ? 'ready' : 'failed');
        });

        return () => {
            controller.abort();
            clearInterval(tick);
        };
    }, [round]);

    const retry = useCallback(() => setRound((r) => r + 1), []);

    // פס התקדמות שמתקרב לאט ל-92% ונעצר שם עד שהשרת עונה
    const progress = Math.min(0.92, 1 - Math.exp(-elapsed / (EXPECTED_WAKE_MS / 2.2)));
    const barRef = useCssVariables({ '--progress': progress.toFixed(3) });

    if (phase === 'ready') return children;

    // הרגע הראשון: רק רקע היער (backdrop.css), כדי שלא יהבהב מסך כשהשרת עונה מהר
    if (phase === 'checking' && elapsed < SPLASH_AFTER_MS) return null;

    const waking = phase === 'checking' && elapsed >= WAKING_AFTER_MS;
    const failed = phase === 'failed';

    return (
        <main className={styles.screen} aria-busy={!failed}>
            <div className={styles.glowCyan} aria-hidden="true" />
            <div className={styles.glowViolet} aria-hidden="true" />

            <div className={`${styles.emblemWrap} ${failed ? styles.still : ''}`} aria-hidden="true">
                <svg className={`${styles.gear} ${styles.gearBig}`} viewBox="0 0 100 100"><use href="#serverGateGear" /></svg>
                <svg className={`${styles.gear} ${styles.gearSmall}`} viewBox="0 0 100 100"><use href="#serverGateGear" /></svg>
                <img src={emblem} alt="" className={styles.emblem} />
                <span className={styles.sand} />
            </div>

            {/* צורת גלגל השיניים, פעם אחת, לשני הגלגלים */}
            <svg width="0" height="0" className={styles.defs} aria-hidden="true">
                <defs>
                    <g id="serverGateGear">
                        <path d="M50 8l6 0 2 10 7 3 8-6 8 8-6 8 3 7 10 2 0 12-10 2-3 7 6 8-8 8-8-6-7 3-2 10-12 0-2-10-7-3-8 6-8-8 6-8-3-7-10-2 0-12 10-2 3-7-6-8 8-8 8 6 7-3 2-10z"
                            fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                        <circle cx="50" cy="50" r="13" fill="none" stroke="currentColor" strokeWidth="3" />
                    </g>
                </defs>
            </svg>

            {failed ? (
                <div className={styles.text} role="alert">
                    <h1 className={styles.title}>לא הצלחנו להתחבר לשרת כרגע.</h1>
                    <p className={styles.subtitle}>כדאי לבדוק את החיבור לאינטרנט ולנסות שוב בעוד רגע.</p>
                    <button type="button" className={styles.retry} onClick={retry}>נסה שוב</button>
                </div>
            ) : (
                <div className={styles.text} role="status">
                    <h1 className={styles.title}>{waking ? 'השרת מתעורר לחיים... מיד מתחילים!' : 'פותחים את השער…'}</h1>
                    {waking && (
                        <>
                            <p className={styles.subtitle}>אנחנו מתחברים לשרת המשחק. החיבור הראשון עשוי לקחת מעט יותר זמן.</p>
                            <div ref={barRef} className={styles.bar} role="progressbar" aria-label="התחברות לשרת"
                                aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                                <span className={styles.barFill} />
                            </div>
                        </>
                    )}
                </div>
            )}
        </main>
    );
};

export default ServerGate;
