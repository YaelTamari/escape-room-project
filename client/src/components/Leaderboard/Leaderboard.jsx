import React from 'react';
import GemStone from '../GemStone/GemStone';
import styles from './Leaderboard.module.css';

const MEDAL_CLASS = { 1: 'gold', 2: 'silver', 3: 'bronze' };

// מדליון המקום: זהב / כסף / ארד ל-3 הראשונים, ומספר פשוט לשאר
const RankBadge = ({ rank }) => {
    const medal = MEDAL_CLASS[rank];
    return (
        <span className={`${styles.rank} ${medal ? styles[medal] : ''}`} aria-label={`מקום ${rank}`}>
            {rank}
        </span>
    );
};

const Row = ({ entry, highlight }) => {
    const medal = MEDAL_CLASS[entry.rank];
    const classes = [
        styles.row,
        medal ? styles[`row_${medal}`] : '',
        highlight ? styles.me : ''
    ].filter(Boolean).join(' ');

    return (
        <li className={classes} aria-current={highlight ? 'true' : undefined}>
            <RankBadge rank={entry.rank} />
            <span className={styles.name}>
                {entry.username}
                {highlight && <span className={styles.meTag}>זה אני</span>}
            </span>
            <span className={styles.stages}>{entry.completedStages} שלבים</span>
            <span className={styles.points}>{entry.points}</span>
        </li>
    );
};

/**
 * טבלת המובילים (היכל התהילה).
 * leaders: [{ rank, username, points, completedStages, isMe }] מ-GET /game/leaderboard (מנהלות לא נכללות)
 * me:      { rank, points } של השחקן המחובר, או null (מנהלת)
 * hiddenAsDeveloper: המשתמש/ת המחובר/ת היא מנהלת, ולכן לא מופיעה בדירוג
 * meName / meStages: השם ומספר השלבים של השחקן המחובר (לשורה שלו כשהוא מחוץ ל-10 הראשונים)
 * titleId:  מזהה לכותרת (החלון הקופץ מקשר אליה ב-aria-labelledby)
 * actions:  כפתורים בתחתית (למשל "חזרה ללובי" בחלון הקופץ)
 * scrollable: גלילה פנימית כשהטבלה גבוהה מהמסך (בחלון הקופץ)
 */
const Leaderboard = ({ leaders = [], me, meName, meStages = 0, hiddenAsDeveloper = false, id, titleId = 'leaderboard-title', actions, scrollable = false }) => {
    const meInTop = leaders.some(l => l.isMe);

    return (
        <section id={id} className={styles.panel} aria-labelledby={titleId}>
            <GemStone tone="gold" className={styles.gem} />
            <div className={`${styles.inner} ${scrollable ? styles.scrollable : ''}`}>
                <h2 id={titleId} className={styles.title}>היכל התהילה</h2>
                <p className={styles.subtitle}>עשרת השחקנים המובילים · סכום השיאים בכל השלבים</p>

                {leaders.length === 0 ? (
                    <p className={styles.empty}>עוד אין שחקנים בטבלה. מי יהיה/תהיה הראשון/ה?</p>
                ) : (
                    <>
                        <div className={styles.headRow} aria-hidden="true">
                            <span>מקום</span><span>שחקן</span><span>שלבים</span><span>נקודות</span>
                        </div>
                        <ol className={styles.list}>
                            {leaders.map(entry => (
                                <Row key={`${entry.rank}-${entry.username}`} entry={entry} highlight={entry.isMe} />
                            ))}
                        </ol>
                    </>
                )}

                {/* השחקן המחובר מחוץ ל-10 הראשונים: שורה נפרדת עם המיקום שלו */}
                {me && !meInTop && (
                    <>
                        <div className={styles.gap} aria-hidden="true">⋯</div>
                        <ol className={styles.list}>
                            <Row entry={{ rank: me.rank, username: meName, points: me.points, completedStages: meStages }} highlight />
                        </ol>
                    </>
                )}

                {hiddenAsDeveloper && (
                    <p className={styles.note}>מנהלות לא מופיעות בדירוג, כדי שהטבלה תשקף רק שחקנים.</p>
                )}

                {actions && <div className={styles.actions}>{actions}</div>}
            </div>
        </section>
    );
};

export default Leaderboard;
