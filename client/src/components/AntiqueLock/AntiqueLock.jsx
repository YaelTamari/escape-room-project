import React, { useId } from 'react';
import styles from './AntiqueLock.module.css';

/**
 * מנעול עתיק מעוטר (SVG), עם מפתח עתיק שנכנס לחור, מסתובב ומשחרר את הקשת.
 * השפה העיצובית הזו תשמש גם את מנעולי הקומבינציה של שלב 12.
 *
 * state:
 *   'locked'  — סגור, בלי מפתח
 *   'opening' — האנימציה המלאה (1.9 שניות). ציר הזמן תואם ל-LOCK_TIMELINE ב-audioEngine.js:
 *               0–0.55s המפתח מתקרב ונכנס · 0.8–1.15s המפתח מסתובב · 1.3s הקשת משתחררת
 *   'open'    — פתוח: המפתח מסובב בחור והקשת פתוחה (בלי אנימציה)
 * size: 'lg' (חלונית ההצלחה) | 'md'
 */
const AntiqueLock = ({ state = 'locked', size = 'lg', className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const ids = {
        brass: `al-brass-${uid}`,
        brassDark: `al-brass-dark-${uid}`,
        shackle: `al-shackle-${uid}`,
        key: `al-key-${uid}`,
        glow: `al-glow-${uid}`
    };

    return (
        <svg
            className={`${styles.lock} ${styles[size]} ${styles[state]} ${className}`}
            viewBox="0 0 140 180"
            aria-hidden="true"
            focusable="false"
        >
            <defs>
                {/* פליז מבריק: אור בצד שמאל-עליון, כהה בקצוות */}
                <radialGradient id={ids.brass} cx="0.35" cy="0.3" r="0.85">
                    <stop offset="0%" className={styles.brassLight} />
                    <stop offset="55%" className={styles.brassMid} />
                    <stop offset="100%" className={styles.brassDeep} />
                </radialGradient>
                <linearGradient id={ids.brassDark} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className={styles.plateLight} />
                    <stop offset="100%" className={styles.plateDark} />
                </linearGradient>
                {/* הקשת: ברזל מושחר עם ברק */}
                <linearGradient id={ids.shackle} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" className={styles.ironDark} />
                    <stop offset="45%" className={styles.ironLight} />
                    <stop offset="100%" className={styles.ironDark} />
                </linearGradient>
                <linearGradient id={ids.key} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" className={styles.keyLight} />
                    <stop offset="100%" className={styles.keyDark} />
                </linearGradient>
                <radialGradient id={ids.glow} cx="0.5" cy="0.5" r="0.5">
                    <stop offset="0%" className={styles.glowCenter} />
                    <stop offset="100%" className={styles.glowEdge} />
                </radialGradient>
            </defs>

            {/* הקשת: מסתובבת סביב הרגל הימנית (x=102) כשהיא משתחררת */}
            <g className={styles.shackle}>
                <path className={styles.shackleBar} d="M38 82 V54 a32 32 0 0 1 64 0 V82" stroke={`url(#${ids.shackle})`} />
                <path className={styles.shackleShine} d="M42 70 V54 a28 28 0 0 1 22 -27" />
            </g>

            {/* גוף המנעול: מגן עם תחתית מעוגלת */}
            <g className={styles.body}>
                <path
                    className={styles.bodyShape}
                    d="M20 84 Q20 72 32 72 H108 Q120 72 120 84 V128 Q120 170 70 174 Q20 170 20 128 Z"
                    fill={`url(#${ids.brass})`}
                />
                {/* מסגרת חרוטה פנימית */}
                <path className={styles.engrave} d="M29 86 Q29 80 35 80 H105 Q111 80 111 86 V127 Q111 160 70 165 Q29 160 29 127 Z" />
                {/* פס עליון מוגבה */}
                <path className={styles.band} d="M22 90 H118" />

                {/* סלסולים חרוטים בצדדים ובתחתית */}
                <path className={styles.scroll} d="M37 100 c7 -8 17 -3 14 5 c-2 6 -10 5 -9 -1" />
                <path className={styles.scroll} d="M103 100 c-7 -8 -17 -3 -14 5 c2 6 10 5 9 -1" />
                <path className={styles.scroll} d="M38 132 c4 9 12 12 18 8" />
                <path className={styles.scroll} d="M102 132 c-4 9 -12 12 -18 8" />
                <path className={styles.scroll} d="M56 156 q14 9 28 0" />
                <path className={styles.scroll} d="M64 162 q6 3 12 0" />

                {/* מסמרות */}
                <circle className={styles.rivet} cx="33" cy="84" r="2.6" />
                <circle className={styles.rivet} cx="107" cy="84" r="2.6" />
                <circle className={styles.rivet} cx="38" cy="148" r="2.3" />
                <circle className={styles.rivet} cx="102" cy="148" r="2.3" />

                {/* לוחית חור המנעול: טיפה מעוטרת */}
                <path
                    className={styles.plate}
                    d="M70 96 C81 104 87 110 87 121 C87 132 80 139 70 147 C60 139 53 132 53 121 C53 110 59 104 70 96 Z"
                    fill={`url(#${ids.brassDark})`}
                />
                <circle className={styles.keyholeGlow} cx="70" cy="120" r="16" fill={`url(#${ids.glow})`} />
                <circle className={styles.keyhole} cx="70" cy="115" r="5.2" />
                <path className={styles.keyhole} d="M66.6 118 h6.8 l2.6 14 h-12 z" />
            </g>

            {/* המפתח העתיק: הציר שלו הוא מרכז חור המנעול (70,118) */}
            <g className={styles.key}>
                <g fill={`url(#${ids.key})`} className={styles.keyMetal}>
                    {/* ראש המפתח: שלושה עלים (תלתן) עם עיגול במרכז */}
                    <circle cx="70" cy="60" r="8.5" />
                    <circle cx="60.5" cy="72" r="8.5" />
                    <circle cx="79.5" cy="72" r="8.5" />
                    <rect x="66.5" y="76" width="7" height="34" rx="2" />
                    {/* צווארון ליד החור */}
                    <rect x="62.5" y="106" width="15" height="5" rx="2" />
                </g>
                <circle className={styles.keyHole} cx="70" cy="60" r="3.4" />
                <circle className={styles.keyHole} cx="60.5" cy="72" r="3.4" />
                <circle className={styles.keyHole} cx="79.5" cy="72" r="3.4" />
                <circle className={styles.keyHole} cx="70" cy="69" r="2" />
            </g>
        </svg>
    );
};

export default AntiqueLock;
