import React, { useEffect, useId, useRef } from 'react';
import AntiqueLock from '../AntiqueLock/AntiqueLock';
import styles from './StageResult.module.css';
import Icon from '../Icon/Icon';

/**
 * חלונית סוף שלב. לא מגילה, אלא חלון כהה-זהב בעיצוב המשחק.
 *
 * variant="success": המנעול נפתח, פירוט הניקוד (בסיס, טעויות, רמז, בונוס זמן), ושיא אישי.
 *   result: התשובה מהשרת (score, maxScore, breakdown, improved, firstCompletion, previousBest, bestScore, pointsEarned)
 *   successMessage: הודעת ההצלחה שהמנהלת כתבה לשאלה
 *   hasNext / onNext, onFinish (בשלב האחרון), onRetry, onExit
 *
 * variant="failure": החול אזל. "נסה שוב" או "חזרה לכל החדרים".
 *   previousBest: השיא שנשמר
 */
const StageResult = ({ variant, result, successMessage, previousBest = 0, hasNext, onNext, onFinish, onRetry, onExit }) => {
    const titleId = useId();
    const primaryRef = useRef(null);

    // מיקוד בכפתור הראשי, כדי שאפשר יהיה להמשיך ב-Enter
    useEffect(() => { primaryRef.current?.focus({ preventScroll: true }); }, []);

    if (variant === 'failure') {
        return (
            <div className={styles.overlay}>
                <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className={`${styles.box} ${styles.failure}`}>
                    <div className={styles.sandIcon} aria-hidden="true"><Icon name="hourglass" size="xl" /></div>
                    <h2 id={titleId} className={styles.title}>החול אזל</h2>
                    <p className={styles.text}>הניסיון נכשל, ולא נוספו נקודות על השלב הזה.</p>
                    {previousBest > 0 && (
                        <p className={styles.keepBest}>השיא הקודם שלך בשלב ({previousBest}) נשמר.</p>
                    )}
                    <div className={styles.actions}>
                        <button ref={primaryRef} type="button" onClick={onRetry} className={styles.primary}>
                            <Icon name="hourglass" /> נסה שוב
                        </button>
                        <button type="button" onClick={onExit} className={styles.secondary}>
                            <Icon name="castle" /> חזרה לכל החדרים
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const { score, maxScore, breakdown = {}, improved, firstCompletion, bestScore, pointsEarned } = result;

    let title = 'המנעול נפתח!';
    if (!firstCompletion) title = improved ? 'שיא חדש!' : 'פתרת שוב!';

    // שורות פירוט הניקוד: מוצגות רק השורות שרלוונטיות לניסיון הזה
    const rows = [{ label: 'פתרון נכון', value: `${breakdown.base ?? 7}` }];
    if (breakdown.wrongPenalty) rows.push({ label: 'תשובות שגויות', value: `−${breakdown.wrongPenalty}`, minus: true });
    if (breakdown.hintPenalty) rows.push({ label: 'רמז', value: `−${breakdown.hintPenalty}`, minus: true });
    if (maxScore > 7) rows.push({ label: 'בונוס זמן', value: `+${breakdown.timeBonus ?? 0}`, plus: true });

    let recordLine;
    // "נוספה נקודה אחת" / "נוספו 3 נקודות"
    const added = pointsEarned === 1 ? 'נוספה נקודה אחת' : `נוספו ${pointsEarned} נקודות`;
    if (firstCompletion) recordLine = `${added} לניקוד שלך`;
    else if (improved) recordLine = `שיפרת מ-${result.previousBest} ל-${score} · ${added}`;
    else recordLine = `השיא שלך נשאר ${bestScore}, ולכן לא נוספו נקודות`;

    return (
        <div className={styles.overlay}>
            <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className={`${styles.box} ${styles.success}`}>
                {/* מנעול עתיק: בפתרון ראשון המפתח נכנס, מסתובב ומשחרר את הקשת. בפתרון חוזר הוא כבר פתוח */}
                <AntiqueLock state={firstCompletion ? 'opening' : 'open'} size="lg" className={styles.lock} />
                <h2 id={titleId} className={styles.title}>{title}</h2>

                {successMessage && <p className={styles.story}>{successMessage}</p>}

                <dl className={styles.scoreTable}>
                    {rows.map(row => (
                        <div key={row.label} className={styles.row}>
                            <dt>{row.label}</dt>
                            <dd className={row.minus ? styles.minus : row.plus ? styles.plus : ''}>{row.value}</dd>
                        </div>
                    ))}
                    <div className={`${styles.row} ${styles.total}`}>
                        <dt>ציון השלב</dt>
                        <dd>{score} / {maxScore}</dd>
                    </div>
                </dl>

                <p className={`${styles.record} ${improved ? styles.recordUp : ''}`} aria-live="polite">
                    {improved && !firstCompletion && <Icon name="trophy" />}
                    {recordLine}
                </p>

                <div className={styles.actions}>
                    {hasNext ? (
                        <button ref={primaryRef} type="button" onClick={onNext} className={styles.primary}>
                            לשלב הבא
                        </button>
                    ) : (
                        <button ref={primaryRef} type="button" onClick={onFinish} className={styles.primary}>
                            <Icon name="trophy" /> סיום החדר
                        </button>
                    )}
                    <button type="button" onClick={onRetry} className={styles.secondary}>
                        שחק שוב לשיפור שיא
                    </button>
                    <button type="button" onClick={onExit} className={styles.ghost}>
                        <Icon name="castle" /> חזרה לכל החדרים
                    </button>
                </div>
            </div>
        </div>
    );
};

export default StageResult;
