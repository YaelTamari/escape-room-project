import React from 'react';
import LockIcon from '../LockIcon/LockIcon';
import styles from './StageTrack.module.css';
import Icon from '../Icon/Icon';
import { assetUrl } from '../../config';

// מפתח הזהב: מסמן שלב פתוח שעוד לא הושלם
const GOLDEN_KEY = assetUrl('/assets/map-icons/key.png');

/**
 * שורת השלבים בחדר: כוכבים לשלב שהושלם, מפתח זהב לשלב פתוח, ומנעול סגור לשלב נעול.
 * stages:        השאלות מהשרת (completed, unlocked, best_score, max_score)
 * currentIndex:  השלב שמשחקים עכשיו
 * openingIndex:  שלב שנפתח הרגע (מקבל אנימציית פתיחת מנעול)
 * onSelect(i):   לחיצה על שלב פתוח (למשל כדי לשפר שיא)
 * disabled:      בזמן שחלונית פתוחה
 */
const StageTrack = ({ stages, currentIndex, openingIndex = -1, onSelect, disabled = false }) => {
    const completedCount = stages.filter(s => s.completed).length;

    return (
        <nav className={styles.track} aria-label="שלבי החדר">
            <ol className={styles.list}>
                {stages.map((stage, index) => {
                    const isCurrent = index === currentIndex;
                    const isOpening = index === openingIndex;
                    const canSelect = stage.unlocked && !isCurrent && !disabled;

                    let icon;
                    if (stage.completed) icon = <span className={styles.key} aria-hidden="true"><Icon name="stars" size="md" /></span>;
                    else if (isOpening) icon = <LockIcon state="opening" />;
                    else if (stage.unlocked) icon = <img src={GOLDEN_KEY} alt="" aria-hidden="true" className={styles.goldenKey} draggable="false" />;
                    else icon = <LockIcon state="locked" />;

                    const label = stage.completed
                        ? `שלב ${index + 1}: הושלם, שיא ${stage.best_score} מתוך ${stage.max_score}`
                        : stage.unlocked ? `שלב ${index + 1}: פתוח` : `שלב ${index + 1}: נעול`;

                    const classes = [
                        styles.stage,
                        isCurrent ? styles.current : '',
                        stage.completed ? styles.done : '',
                        !stage.unlocked ? styles.locked : ''
                    ].filter(Boolean).join(' ');

                    return (
                        <li key={stage.id} className={styles.item}>
                            <button
                                type="button"
                                className={classes}
                                onClick={() => canSelect && onSelect(index)}
                                disabled={!canSelect}
                                aria-current={isCurrent ? 'step' : undefined}
                                aria-label={label}
                                title={label}
                            >
                                {icon}
                                <span className={styles.number}>{index + 1}</span>
                                {stage.completed && <span className={styles.best}>{stage.best_score}</span>}
                            </button>
                        </li>
                    );
                })}
            </ol>
            <span className={styles.counter}>{completedCount}/{stages.length}</span>
        </nav>
    );
};

export default StageTrack;
