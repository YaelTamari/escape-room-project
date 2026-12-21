import React, { useEffect, useId, useRef, useState, useCallback } from 'react';
import GemStone from '../GemStone/GemStone';
import StarRating from '../StarRating/StarRating';
import { starsFor, STAR_THRESHOLDS } from '../../utils/stars';
import { useCssVariables } from '../../hooks/useCssVariables';
import HallOfFameModal from '../Leaderboard/HallOfFameModal';
import styles from './RoomComplete.module.css';
import Icon from '../Icon/Icon';
import ShareAchievement from '../ShareAchievement/ShareAchievement';

// שורת שלב: מספר, פס ניקוד (רוחב לפי משתנה CSS) והציון. "שיא חדש" אם השתפר בביקור הזה
const StageRow = ({ stage }) => {
    const ratio = stage.maxScore ? Math.min(1, stage.bestScore / stage.maxScore) : 0;
    const rowRef = useCssVariables({ '--score-ratio': ratio.toFixed(3) });
    return (
        <li ref={rowRef} className={styles.row}>
            <span className={styles.stageName}>שלב {stage.stage}</span>
            <span className={styles.gauge} aria-hidden="true"><span className={styles.gaugeFill} /></span>
            <span className={styles.score}>{stage.bestScore} / {stage.maxScore}</span>
            {stage.newRecord && <span className={styles.recordTag}>שיא חדש</span>}
        </li>
    );
};

// כמה נקודות חסרות לכוכב הבא (או null אם כבר יש 3)
const pointsToNextStar = (total, max) => {
    const stars = starsFor(total, max);
    if (stars >= 3 || !max) return null;
    const threshold = stars === 2 ? STAR_THRESHOLDS.three : STAR_THRESHOLDS.two;
    return Math.max(1, Math.ceil(threshold * max) - total);
};

/**
 * מסך סיום חדר: חגיגי, כהה-זהב.
 * stages: [{ stage, bestScore, maxScore, newRecord }] · bestTotal / maxTotal: סכום השיאים מתוך המקסימום
 * onLobby: חזרה ללובי · onImprove: חזרה לשלב הראשון לשיפור שיאים
 */
const RoomComplete = ({ roomTitle, stages, bestTotal, maxTotal, onLobby, onImprove }) => {
    const titleId = useId();
    const primaryRef = useRef(null);
    const stars = starsFor(bestTotal, maxTotal);
    const percent = maxTotal ? Math.round((bestTotal / maxTotal) * 100) : 0;
    const nextStar = pointsToNextStar(bestTotal, maxTotal);
    const [showHall, setShowHall] = useState(false);   // "🏆 היכל התהילה" מעל מסך הסיום
    const closeHall = useCallback(() => setShowHall(false), []);

    useEffect(() => { primaryRef.current?.focus({ preventScroll: true }); }, []);

    return (
        <div className={styles.overlay}>
            <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className={styles.box}>
                <GemStone tone="gold" className={styles.gem} />
                <div className={styles.inner}>
                    <p className={styles.kicker}>{roomTitle}</p>
                    <h2 id={titleId} className={styles.title}>החדר פוצח!</h2>

                    <div className={styles.starsWrap}>
                        <StarRating stars={stars} size="lg" animated label={`${stars} מתוך 3 כוכבים`} />
                    </div>

                    <p className={styles.total}>
                        <span className={styles.totalNumber}>{bestTotal} / {maxTotal}</span>
                        <span className={styles.totalLabel}>נקודות · {percent}%</span>
                    </p>
                    {nextStar && <p className={styles.nextStar}>עוד {nextStar} נקודות לכוכב הבא</p>}

                    <ol className={styles.rows} aria-label="ניקוד לפי שלבים">
                        {stages.map(stage => <StageRow key={stage.stage} stage={stage} />)}
                    </ol>

                    <div className={styles.actions}>
                        <button ref={primaryRef} type="button" onClick={onLobby} className={styles.primary}>
                            <Icon name="castle" /> חזרה ללובי
                        </button>
                        <button type="button" onClick={() => setShowHall(true)} className={`${styles.secondary} ${styles.hallButton}`}>
                            <Icon name="trophy" /> היכל התהילה
                        </button>
                        <button type="button" onClick={onImprove} className={styles.secondary}>
                            שפר שיאים
                        </button>
                        <ShareAchievement
                            message={`פיצחתי את החדר "${roomTitle}" ב-EscapeMaster עם ${stars} מתוך 3 כוכבים (${bestTotal}/${maxTotal} נקודות)! 🏆`} />
                    </div>
                </div>
            </div>
            {showHall && <HallOfFameModal onClose={closeHall} />}
        </div>
    );
};

export default RoomComplete;
