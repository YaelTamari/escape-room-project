import { useEffect } from 'react';
import audioEngine from '../services/audioEngine';
import { TENSE_RATIO } from './useCountdown';

/**
 * מחבר את "שלב הזמן" של שעון החול לפסקול ולתקתוק.
 * מקור אמת אחד: אותו phase שצובע את החול באדום מגביר גם את המתח בשמע.
 *
 * calm            → פסקול רגיל, בלי תקתוק
 * tense / final   → (15% אחרונים) עוצמה וקצב עולים בהדרגה, ותקתוק שמואץ מ-1 ל-4 בשנייה
 * expired / כבוי  → בלי תקתוק ובלי מתח
 */
export const useStageAudio = ({ active, phase, ratio }) => {
    const inTension = active && (phase === 'tense' || phase === 'final');

    // urgency: 0 בתחילת אזור המתח, 1 בשנייה האחרונה. מעוגל לעשיריות,
    // כדי לא לשלוח למנוע השמע עדכון בכל 200ms כשהשינוי זניח
    const urgency = inTension ? Math.round((1 - Math.min(1, ratio / TENSE_RATIO)) * 10) / 10 : 0;

    useEffect(() => {
        if (!inTension) {
            audioEngine.setTension(0);
            audioEngine.setTickRate(0);
            return;
        }
        audioEngine.setTension(0.35 + urgency * 0.65);
        audioEngine.setTickRate(1 + urgency * 3);
    }, [inTension, urgency]);

    // יציאה מהשלב: בלי תקתוק
    useEffect(() => () => audioEngine.setTickRate(0), []);
};
