import React from 'react';
import GemStone from '../GemStone/GemStone';
import Icon from '../Icon/Icon';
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

// תגי ההישגים (דינמיים, מחושבים בשרת): נצנוץ זהב לכל תג, והשם בטולטיפ ולקורא מסך
const Badges = ({ badges = [] }) => (
    <span className={styles.badges}>
        {badges.map(b => (
            <span key={b.id} className={styles.badge} title={b.label}>
                <Icon name="sparkles" size="xs" label={b.label} />
            </span>
        ))}
    </span>
);

// גוון הגביע לפי המקום: זהב (מקורי), כסף וארד (פילטר CSS)
const TROPHY_TONE = { 1: undefined, 2: 'silver', 3: 'bronze' };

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
                {/* סימן התפקיד: טירה לשחקן, שרביט למנהל/ת (מנהלות לא בדירוג, אבל הסימן מוכן) */}
                <Icon name={entry.role === 'developer' ? 'wand' : 'castle'} size="xs" className={styles.roleMark}
                    label={entry.role === 'developer' ? 'מנהל/ת' : 'שחקן/ית'} />
                <span className={styles.nameText}>{entry.username}</span>
                {highlight && <span className={styles.meTag}>זה אני</span>}
                <Badges badges={entry.badges} />
            </span>
            <span className={styles.stat} title="חדרים שהושלמו">{entry.completedRooms ?? 0}</span>
            <span className={styles.stat} title="כוכבים">{entry.totalStars ?? 0}<Icon name="stars" size="xs" className={styles.starMark} /></span>
            <span className={styles.points}>{entry.points}</span>
        </li>
    );
};

/** הפודיום: מקומות 1–3 על במות בגובה שונה (2 מימין, 1 באמצע וגבוה, 3 משמאל) */
const Podium = ({ top }) => {
    const order = [top.find(e => e.rank === 2) || top[1], top[0], top.find(e => e.rank === 3) || top[2]].filter(Boolean);
    return (
        <ol className={styles.podium} aria-label="שלושת המובילים">
            {order.map(entry => (
                <li key={`${entry.rank}-${entry.username}`} className={`${styles.step} ${styles[`step_${MEDAL_CLASS[entry.rank] || 'bronze'}`]} ${entry.isMe ? styles.stepMe : ''}`}>
                    {/* כתר מעל המקום הראשון, וגביע בגוון המדליה מעל כל במה */}
                    <span className={styles.crown} aria-hidden="true">{entry.rank === 1 && <Icon name="crown2" size="md" />}</span>
                    <Icon name="trophy" size={entry.rank === 1 ? 'xl' : 'lg'} tone={TROPHY_TONE[entry.rank]} className={styles.trophy} />
                    <RankBadge rank={entry.rank} />
                    <span className={styles.stepName}>{entry.username}</span>
                    <span className={styles.stepPoints}>{entry.points} נק׳</span>
                    <Badges badges={entry.badges} />
                    <span className={styles.stepBase} aria-hidden="true" />
                </li>
            ))}
        </ol>
    );
};

/**
 * טבלת המובילים (היכל התהילה): פודיום ל-3 הראשונים, ואחריו טבלה עם חדרים, כוכבים, תגים ונקודות.
 * leaders: [{ rank, username, points, completedStages, completedRooms, totalStars, badges, isMe }] מ-GET /game/leaderboard
 * me:      { rank, points, completedRooms, totalStars, badges } של השחקן המחובר, או null (מנהלת)
 * hiddenAsDeveloper: המשתמש/ת המחובר/ת היא מנהלת, ולכן לא מופיעה בדירוג
 * meName: השם של השחקן המחובר (לשורה שלו כשהוא מחוץ ל-10 הראשונים)
 * titleId · actions · scrollable: כמו קודם (לחלון הקופץ)
 */
const Leaderboard = ({ leaders = [], me, meName, hiddenAsDeveloper = false, id, titleId = 'leaderboard-title', actions, scrollable = false }) => {
    const meInTop = leaders.some(l => l.isMe);
    const podium = leaders.filter(l => l.rank <= 3).slice(0, 3);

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
                        {podium.length > 0 && <Podium top={podium} />}
                        {/* מקרא: מה מסמנים האייקונים בטבלה */}
                        <p className={styles.legend}>
                            <span className={styles.legendItem}><Icon name="castle" size="xs" /> שחקן/ית</span>
                            <span className={styles.legendItem}><Icon name="wand" size="xs" /> מנהל/ת</span>
                            <span className={styles.legendItem}><Icon name="sparkles" size="xs" /> תג הישג</span>
                            <span className={styles.legendItem}><Icon name="stars" size="xs" /> כוכבים</span>
                        </p>
                        <div className={styles.headRow} aria-hidden="true">
                            <span>מקום</span><span>שחקן והישגים</span><span>חדרים</span><span>כוכבים</span><span>נקודות</span>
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
                            <Row entry={{ ...me, username: meName }} highlight />
                        </ol>
                    </>
                )}

                {hiddenAsDeveloper && (
                    <p className={styles.note}><Icon name="wand" size="xs" /> מנהלות לא מופיעות בדירוג, כדי שהטבלה תשקף רק שחקנים.</p>
                )}

                {actions && <div className={styles.actions}>{actions}</div>}
            </div>
        </section>
    );
};

export default Leaderboard;
