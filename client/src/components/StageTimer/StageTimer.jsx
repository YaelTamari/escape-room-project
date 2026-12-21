import React from 'react';
import Hourglass from '../Hourglass/Hourglass';
import { formatClock, getTimePhase } from '../../hooks/useCountdown';
import { useCssVariables } from '../../hooks/useCssVariables';
import styles from './StageTimer.module.css';

const PHASE_TEXT = { tense: 'הזמן אוזל', final: 'שניות אחרונות!', expired: 'הזמן נגמר' };

/**
 * שעון השלב שנשאר גלוי כל הזמן, גם כשגוללים את השאלה.
 * - בדסקטופ: עמודה בצד המסך עם position: sticky, ובה שעון החול המלא.
 * - במובייל: פס עליון קומפקטי (sticky מתחת ל-Navbar): שעון קטן, הזמן ופס חול אופקי.
 * שתי התצוגות מקבלות את אותם נתונים. CSS בוחר איזו מהן מוצגת לפי רוחב המסך.
 *
 * remainingSeconds / totalSeconds: מ-useCountdown · running: האם החול זורם
 * totalSeconds ריק (עוד לא התחיל ניסיון): שעון מלא ועומד
 * paused: השחקן לחץ "השהה" (החול עומד ומוצגת התווית "מושהה")
 * children: פעולה שנדבקת יחד עם השעון (כפתור "השהה וחזור"), בעמודה בדסקטופ ובסוף הפס במובייל
 */
const StageTimer = ({ remainingSeconds, totalSeconds, running, paused = false, children }) => {
    const total = totalSeconds || 1;
    const remaining = totalSeconds ? remainingSeconds : 1;
    const ratio = Math.min(1, Math.max(0, remaining / total));
    const phase = totalSeconds ? getTimePhase(remaining, total) : 'calm';

    // כמה חול נשאר עובר ל-CSS כמשתנה, לרוחב פס החול במובייל
    const barRef = useCssVariables({ '--time-ratio': ratio.toFixed(4) });

    return (
        <aside className={`${styles.timer} ${styles[phase]}`} aria-label="שעון השלב">
            {/* דסקטופ: שעון החול המלא */}
            <div className={styles.desktop}>
                <Hourglass remainingSeconds={remaining} totalSeconds={total} running={running && !!totalSeconds} />
                <p className={styles.caption}>
                    {paused ? 'השעון מושהה ⏸' : 'הזמן שנשאר מוסיף עד 3 נקודות בונוס'}
                </p>
                {children && <div className={styles.action}>{children}</div>}
            </div>

            {/* מובייל: פס קומפקטי. השעון הקטן כאן קישוטי, והזמן מוקרא מהטקסט */}
            <div ref={barRef} className={styles.mobileBar} role="timer" aria-label={`נותרו ${formatClock(remaining)}`}>
                <span className={styles.miniGlass} aria-hidden="true">
                    <Hourglass remainingSeconds={remaining} totalSeconds={total} running={running && !!totalSeconds} size="sm" showTime={false} />
                </span>
                <span className={styles.time}>{formatClock(remaining)}</span>
                <span className={styles.track} aria-hidden="true"><span className={styles.fill} /></span>
                {paused
                    ? <span className={styles.pausedText}>מושהה</span>
                    : PHASE_TEXT[phase] && <span className={styles.phaseText}>{PHASE_TEXT[phase]}</span>}
                {children && <span className={styles.mobileAction}>{children}</span>}
            </div>
        </aside>
    );
};

export default StageTimer;
