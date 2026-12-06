import React, { useEffect, useState } from 'react';
import Hourglass from './Hourglass';
import { useCountdown, TENSE_RATIO } from '../../hooks/useCountdown';
import audioEngine from '../../services/audioEngine';
import styles from './HourglassDemo.module.css';
import Icon from '../Icon/Icon';

const DEMO_SECONDS = 15; // הדגמה מואצת: כל השלבים (רגיל, מתח, שניות אחרונות) תוך 15 שניות

/**
 * תצוגה מקדימה לטופס החדר: שעון חול שרץ בלולאה מואצת, כדי שהמנהלת תראה
 * ותשמע (אופציונלי) מה השחקן יחווה. stageMinutes הוא הזמן האמיתי לכל שלב.
 */
const HourglassDemo = ({ stageMinutes }) => {
    const [startedAt, setStartedAt] = useState(() => Date.now());
    const [withSound, setWithSound] = useState(false);

    const { remainingSeconds, ratio, phase } = useCountdown({
        startedAt,
        totalSeconds: DEMO_SECONDS,
        finalSeconds: 0, // בהדגמה הקצרה: שלבי הזמן רק לפי אחוזים, כדי שיראו גם את שלב המתח
        onExpire: () => setTimeout(() => setStartedAt(Date.now()), 1200) // לולאה
    });

    // תקתוק בהדגמה: מתחיל במתח ומואץ לקראת הסוף (כמו במשחק)
    useEffect(() => {
        if (!withSound || phase === 'calm' || phase === 'expired') {
            audioEngine.setTickRate(0);
            return;
        }
        const urgency = 1 - Math.min(1, ratio / TENSE_RATIO); // 0 בתחילת המתח, 1 בסוף
        audioEngine.setTickRate(1.5 + urgency * 2.5);
    }, [withSound, phase, ratio]);

    // יציאה מהעמוד או כיבוי הצליל: עוצרים תקתוק
    useEffect(() => () => audioEngine.setTickRate(0), []);

    const toggleSound = async () => {
        if (!withSound) await audioEngine.unlock();
        setWithSound(prev => !prev);
    };

    const minutes = Number(stageMinutes) || 0;

    return (
        <div className={styles.demo}>
            <Hourglass remainingSeconds={remainingSeconds} totalSeconds={DEMO_SECONDS} finalSeconds={0} size="md" showTime={false} />
            <div className={styles.text}>
                <p className={styles.title}><Icon name="hourglass" /> כך ייראה השעון לשחקן</p>
                <p className={styles.caption}>
                    בכל שלב יהיו לשחקן <b>{minutes} {minutes === 1 ? 'דקה' : 'דקות'}</b>.
                    כשנשארים 15% מהזמן החול מאדים, השעון פועם, ומתחיל תקתוק שמואץ עד הסוף.
                </p>
                <p className={styles.demoNote}>(הדגמה מואצת של 15 שניות, בלולאה)</p>
                <button
                    type="button"
                    onClick={toggleSound}
                    className={`${styles.soundButton} ${withSound ? styles.soundOn : ''}`}
                    aria-pressed={withSound}
                >
                    {withSound ? <><Icon name="sound-off" size="xs" /> השתק הדגמה</> : <><Icon name="sound-on" size="xs" /> השמע את התקתוק</>}
                </button>
            </div>
        </div>
    );
};

export default HourglassDemo;
