import React, { useState } from 'react';
import AntiqueLock from '../AntiqueLock/AntiqueLock';
import Icon from '../Icon/Icon';
import GemStone from '../GemStone/GemStone';
import StarRating from '../StarRating/StarRating';
import { starsFor } from '../../utils/stars';
import { useCssVariables } from '../../hooks/useCssVariables';
import styles from './LobbyRoomCard.module.css';

/**
 * כרטיס חדר בלובי.
 * room:     פרטי החדר (title, cover_image_url, difficulty_level, timer_enabled, timer_seconds)
 * progress: ההתקדמות מ-GET /game/progress (stages, completedStages, totalStages, bestTotal, maxTotal,
 *           currentStage, roomCompleted, locked, requiredPoints, missingPoints)
 * imageUrl: כתובת התמונה המלאה
 * onEnter(stage?): כניסה לחדר (בלי stage: לשלב הפתוח המתקדם) · onLocked(): לחיצה על חדר נעול
 * underConstruction: חדר בלי שאלות (מוצג רק למנהלות)
 */
const LobbyRoomCard = ({ room, progress, imageUrl, onEnter, onLocked, underConstruction = false }) => {
    const [shakeKey, setShakeKey] = useState(0);

    const locked = !!progress?.locked;
    const cracked = !!progress?.roomCompleted;
    const stages = progress?.stages || [];
    const started = (progress?.completedStages || 0) > 0;

    let state = 'open';
    if (underConstruction) state = 'building';
    else if (locked) state = 'locked';
    else if (cracked) state = 'cracked';

    // צבע אבן החן לפי מצב החדר
    const gemTone = { open: 'sapphire', cracked: 'gold', locked: 'garnet', building: 'garnet' }[state];

    const stars = cracked ? starsFor(progress.bestTotal, progress.maxTotal) : 0;

    const handleCardClick = () => {
        if (underConstruction) return;
        if (locked) {
            setShakeKey(k => k + 1);
            onLocked?.(room, progress);
            return;
        }
        onEnter(room.id);
    };

    const actionLabel = (() => {
        if (underConstruction) return 'בבנייה';
        // המספרים בכיוון משמאל לימין (אחרת בדף RTL "34 / 50" מוצג "50 / 34")
        if (locked) return <>נעול · <span className={styles.ltr}>{progress.requiredPoints - progress.missingPoints} / {progress.requiredPoints}</span></>;
        if (cracked) return 'שפר שיאים';
        if (started) return `המשך לשלב ${progress.currentStage} ←`;
        return 'היכנס ←';
    })();

    // שעון חול (אייקון שעון) או ללא הגבלת זמן (אייקון נר)
    const timerText = room.timer_enabled
        ? <><Icon name="hourglass" size="xs" /> שעון חול · {Math.round(room.timer_seconds / 60)} דק׳ לשלב</>
        : <><Icon name="candle" size="xs" /> ללא הגבלת זמן</>;

    return (
        <article
            className={`${styles.card} ${styles[state]}`}
            onClick={handleCardClick}
            aria-label={room.title}
        >
            {/* אבן החן המלוטשת (SVG) בראש הכרטיס, בצבע לפי מצב החדר */}
            <GemStone tone={gemTone} className={styles.gem} />

            <div className={styles.inner}>
                <header className={styles.titleBand}>
                    <h3 className={styles.title}>{room.title}</h3>
                </header>

                <div className={styles.imageWrap}>
                    <img src={imageUrl} alt="" className={styles.image} loading="lazy" />
                    {underConstruction && <span className={styles.buildingTag}>בבנייה · אין שאלות</span>}
                </div>

                <div className={styles.divider} aria-hidden="true" />

                <p className={styles.meta}>
                    <span>רמה {room.difficulty_level || 1}</span>
                    <span className={styles.metaSep} aria-hidden="true">|</span>
                    <span>{timerText}</span>
                </p>

                {/* חדר נעול: בלי שורת שלבים (החלטה), רק כמה נקודות חסרות */}
                {state === 'locked' && (
                    <>
                        <p className={styles.lockedText}>
                            דרושות {progress.requiredPoints} נקודות · חסרות לך {progress.missingPoints}
                        </p>
                        <ProgressToUnlock progress={progress} />
                    </>
                )}

                {(state === 'open' || state === 'cracked') && stages.length > 0 && (
                    <div className={styles.stagesRow}>
                        <ol className={styles.stages} aria-label="שלבי החדר">
                            {stages.map(stage => {
                                const label = stage.completed
                                    ? `שלב ${stage.stage}: הושלם, שיא ${stage.bestScore}`
                                    : stage.unlocked ? `שלב ${stage.stage}: פתוח` : `שלב ${stage.stage}: נעול`;
                                const dotClass = stage.completed ? styles.stageDone
                                    : stage.unlocked ? styles.stageOpen : styles.stageLocked;
                                return (
                                    <li key={stage.questionId}>
                                        <button
                                            type="button"
                                            className={`${styles.stageDot} ${dotClass}`}
                                            disabled={!stage.unlocked}
                                            aria-label={label}
                                            title={label}
                                            onClick={(e) => { e.stopPropagation(); onEnter(room.id, stage.stage); }}
                                        >
                                            {stage.stage}
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                        <span className={styles.count}>{progress.completedStages}/{progress.totalStages}</span>
                    </div>
                )}

                {cracked && (
                    <p className={styles.stars}>
                        <StarRating stars={stars} label={`${stars} מתוך 3 כוכבים · ${progress.bestTotal} מתוך ${progress.maxTotal} נקודות`} />
                        <span className={styles.starsScore}>{progress.bestTotal} / {progress.maxTotal}</span>
                    </p>
                )}

                <div className={styles.spacer} aria-hidden="true" />

                <button
                    type="button"
                    className={styles.action}
                    onClick={(e) => { e.stopPropagation(); handleCardClick(); }}
                    disabled={underConstruction}
                >
                    {actionLabel}
                </button>
            </div>

            {/* חדר נעול: מדליון נקי עם מנעול, על קו המסגרת התחתון */}
            {state === 'locked' && (
                <span key={shakeKey} className={`${styles.medallion} ${shakeKey ? styles.medallionShake : ''}`} aria-hidden="true">
                    <AntiqueLock state="locked" size="sm" />
                </span>
            )}
        </article>
    );
};

// פס קטן: כמה נקודות נצברו מתוך הדרוש. הרוחב עובר כמשתנה CSS (בלי inline style)
const ProgressToUnlock = ({ progress }) => {
    const have = progress.requiredPoints - progress.missingPoints;
    const ratio = progress.requiredPoints ? Math.max(0, Math.min(1, have / progress.requiredPoints)) : 0;
    const barRef = useCssVariables({ '--unlock-ratio': ratio.toFixed(3) });
    return (
        <div ref={barRef} className={styles.unlockBar} aria-hidden="true">
            <span className={styles.unlockFill} />
        </div>
    );
};

export default LobbyRoomCard;
