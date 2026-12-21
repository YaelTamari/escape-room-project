import { useEffect, useRef, useState } from 'react';

// ספי "שלבי הזמן" שכל השאר מגיבים אליהם (החול, הפסקול, התקתוק)
export const TENSE_RATIO = 0.15;  // 15% אחרונים: מתח (פעימה אדומה, תקתוק)
export const FINAL_RATIO = 0.05;  // 5% אחרונים: סיום (פעימה מהירה, תקתוק מואץ)
export const FINAL_SECONDS = 10;  // וגם תמיד ב-10 השניות האחרונות

const TICK_MS = 200;

/**
 * מחשב את "שלב הזמן" לפי היחס בין הזמן שנשאר לזמן הכולל.
 * calm = רגיל · tense = מתח · final = שניות אחרונות · expired = נגמר
 */
export const getTimePhase = (remainingSeconds, totalSeconds, finalSeconds = FINAL_SECONDS) => {
    if (remainingSeconds <= 0) return 'expired';
    const ratio = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
    if (ratio > TENSE_RATIO) return 'calm';
    // בתוך אזור המתח: "שניות אחרונות" ב-5% האחרונים, או ב-10 השניות האחרונות (מה שמגיע קודם).
    // הכלל של 10 שניות חל רק בתוך אזור המתח, כדי ששלב קצר (למשל 30 שניות) לא יהיה "אחרון" כמעט כל הזמן
    if (ratio <= FINAL_RATIO || remainingSeconds <= finalSeconds) return 'final';
    return 'tense';
};

/**
 * ספירה לאחור מדויקת.
 * הזמן שנשאר מחושב תמיד לפי השעון (Date.now) מול זמן ההתחלה, ולא ב"מינוס 1 כל שנייה".
 * כך היא מדויקת גם אם הטאב היה ברקע, וגם אחרי רענון כשזמן ההתחלה מגיע מהשרת.
 *
 * startedAt     - זמן ההתחלה במילישניות (Date.now() או זמן מהשרת)
 * totalSeconds  - הזמן הכולל לשלב
 * running       - האם הספירה פעילה
 * clockOffsetMs - הפרש בין שעון השרת לשעון הדפדפן (לשלב 9)
 * onExpire      - נקרא פעם אחת כשהזמן נגמר
 * finalSeconds  - מתחת לכמה שניות (בתוך אזור המתח) נחשב "שניות אחרונות". 0 = רק לפי אחוזים (להדגמה)
 */
export const useCountdown = ({ startedAt, totalSeconds, running = true, clockOffsetMs = 0, onExpire, finalSeconds = FINAL_SECONDS }) => {
    const [now, setNow] = useState(() => Date.now());
    const expiredRef = useRef(false);
    const onExpireRef = useRef(onExpire);
    onExpireRef.current = onExpire;

    // ניסיון חדש, או סנכרון מחדש מול שעון השרת (offset חדש): מאפסים את הדגל "כבר נגמר"
    useEffect(() => { expiredRef.current = false; }, [startedAt, totalSeconds, clockOffsetMs]);

    useEffect(() => {
        if (!running || !startedAt) return undefined;
        setNow(Date.now());
        const id = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => clearInterval(id);
    }, [running, startedAt]);

    const elapsedSeconds = startedAt ? (now + clockOffsetMs - startedAt) / 1000 : 0;
    const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
    const ratio = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
    const phase = getTimePhase(remainingSeconds, totalSeconds, finalSeconds);

    useEffect(() => {
        if (running && startedAt && phase === 'expired' && !expiredRef.current) {
            expiredRef.current = true;
            onExpireRef.current?.();
        }
    }, [phase, running, startedAt]);

    return { remainingSeconds, ratio, phase };
};

// 125 -> "2:05"
export const formatClock = (seconds) => {
    const total = Math.ceil(Math.max(0, seconds));
    const minutes = Math.floor(total / 60);
    const secs = String(total % 60).padStart(2, '0');
    return `${minutes}:${secs}`;
};
