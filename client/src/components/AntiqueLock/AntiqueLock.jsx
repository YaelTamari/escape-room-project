import React, { useId } from 'react';
import styles from './AntiqueLock.module.css';

// חלקיקי אבק זהב וניצוצות שמתפזרים בפתיחה. הכיוון והמרחק של כל אחד נקבעים ב-CSS (nth-child)
const DUST = Array.from({ length: 12 }, (_, i) => i);
const SPARKS = Array.from({ length: 5 }, (_, i) => i);

/**
 * מנעול זהב-ברונזה תלת-ממדי (SVG): הצללות עמוקות, ברק מתכתי וקשת גלילית.
 * השפה העיצובית הזו תשמש גם את מנעולי שלב 12.
 *
 * state:
 *   'locked'  — סגור
 *   'opening' — אנימציית הפתיחה (כ-1.8 שניות). ציר הזמן תואם ל-LOCK_TIMELINE ב-audioEngine.js:
 *               0.12s נקישה · 0.35s הקשת קופצת למעלה והגוף נרתע · 0.40s החור נדלק ואבק זהב מתפזר · 0.70s צלצול
 *   'open'    — פתוח, בלי אנימציה
 * size: 'lg' (חלונית ההצלחה) | 'md' | 'sm' (מדליון בכרטיס הלובי)
 */
const AntiqueLock = ({ state = 'locked', size = 'lg', className = '' }) => {
    const uid = useId().replace(/:/g, '');
    const id = (name) => `gl-${name}-${uid}`;
    const url = (name) => `url(#${id(name)})`;

    return (
        <svg
            className={`${styles.lock} ${styles[size]} ${styles[state]} ${className}`}
            viewBox="0 0 120 150"
            aria-hidden="true"
            focusable="false"
        >
            <defs>
                {/* גוף: אור מלמעלה, ברונזה כהה למטה */}
                <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className={styles.bodyTop} />
                    <stop offset="30%" className={styles.bodyUpper} />
                    <stop offset="68%" className={styles.bodyLower} />
                    <stop offset="100%" className={styles.bodyBottom} />
                </linearGradient>
                {/* צל בצדדים: הגוף נראה מעוגל ולא שטוח */}
                <linearGradient id={id('sides')} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" className={styles.sideDark} />
                    <stop offset="18%" className={styles.sideClear} />
                    <stop offset="78%" className={styles.sideClear} />
                    <stop offset="100%" className={styles.sideDarker} />
                </linearGradient>
                {/* ברק מתכתי: כתם אור רך בפינה העליונה */}
                <radialGradient id={id('spec')} cx="0.3" cy="0.18" r="0.45">
                    <stop offset="0%" className={styles.specCenter} />
                    <stop offset="100%" className={styles.specEdge} />
                </radialGradient>
                {/* מסגרת משופעת: בהירה למעלה, כהה למטה */}
                <linearGradient id={id('rim')} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className={styles.rimLight} />
                    <stop offset="100%" className={styles.rimDark} />
                </linearGradient>
                {/* הקשת: גליל מתכתי (כהה-בהיר-כהה) */}
                <linearGradient id={id('shackle')} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" className={styles.bodyBottom} />
                    <stop offset="35%" className={styles.bodyTop} />
                    <stop offset="60%" className={styles.bodyUpper} />
                    <stop offset="100%" className={styles.bodyBottom} />
                </linearGradient>
                <pattern id={id('brushed')} width="4" height="2.2" patternUnits="userSpaceOnUse">
                    <line x1="0" y1="0.6" x2="4" y2="0.6" className={styles.brushLine} />
                </pattern>
                {/* אור חם בתוך החור */}
                <radialGradient id={id('inner')} cx="0.5" cy="0.45" r="0.6">
                    <stop offset="0%" className={styles.innerHot} />
                    <stop offset="60%" className={styles.innerWarm} />
                    <stop offset="100%" className={styles.innerEdge} />
                </radialGradient>
                <radialGradient id={id('halo')} cx="0.5" cy="0.5" r="0.5">
                    <stop offset="0%" className={styles.haloCenter} />
                    <stop offset="100%" className={styles.haloEdge} />
                </radialGradient>
                <filter id={id('blur')} x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3" />
                </filter>
            </defs>

            {/* הילת זהב מאחורי המנעול */}
            <circle className={styles.halo} cx="60" cy="86" r="62" fill={url('halo')} />

            {/* הקשת */}
            <g className={styles.shackle}>
                <path className={styles.shackleBar} d="M36 74 V46 a24 24 0 0 1 48 0 V74" stroke={url('shackle')} />
                <path className={styles.shackleShine} d="M38.6 60 V46 a21.4 21.4 0 0 1 15 -20.4" />
            </g>

            {/* גוף המנעול */}
            <g className={styles.body}>
                <rect x="10" y="64" width="100" height="80" rx="14" fill={url('rim')} />
                <rect x="14" y="68" width="92" height="72" rx="11" fill={url('body')} />
                <rect x="14" y="68" width="92" height="72" rx="11" fill={url('sides')} />
                <rect x="14" y="68" width="92" height="72" rx="11" fill={url('brushed')} />
                <rect x="14" y="68" width="92" height="72" rx="11" fill={url('spec')} />
                {/* חורי הכניסה של הקשת בראש הגוף */}
                <ellipse className={styles.socket} cx="36" cy="69.5" rx="6" ry="1.8" />
                <ellipse className={styles.socket} cx="84" cy="69.5" rx="6" ry="1.8" />
                <path className={styles.bevelLight} d="M24 69.6 H96" />
                <path className={styles.bevelDark} d="M24 138.4 H96" />

                {/* חור המנעול: שקע עם טבעת משופעת */}
                <circle className={styles.keyRingOuter} cx="60" cy="101" r="16" />
                <circle className={styles.keyRing} cx="60" cy="101" r="13" />
                <g className={styles.keyhole}>
                    <circle cx="60" cy="97" r="4.6" />
                    <path d="M57.2 99.5 h5.6 l1.8 10.5 h-9.2 z" />
                </g>
                {/* האור החם שבוקע מבפנים (נדלק בפתיחה) */}
                <g className={styles.keyholeLight}>
                    <circle cx="60" cy="102" r="12" fill={url('inner')} filter={url('blur')} />
                    <g fill={url('inner')}>
                        <circle cx="60" cy="97" r="4.6" />
                        <path d="M57.2 99.5 h5.6 l1.8 10.5 h-9.2 z" />
                    </g>
                </g>
            </g>

            {/* אבק זהב וניצוצות: יוצאים מראש הגוף, מרחפים החוצה ונעלמים */}
            <g className={styles.particles}>
                {DUST.map(i => <circle key={`d${i}`} className={styles.dust} cx="60" cy="78" r={i % 3 === 0 ? 1.6 : 1.1} />)}
                {SPARKS.map(i => (
                    <path key={`s${i}`} className={styles.spark} d="M60 74.5 l1 2.5 2.5 1 -2.5 1 -1 2.5 -1 -2.5 -2.5 -1 2.5 -1 z" />
                ))}
            </g>
        </svg>
    );
};

export default AntiqueLock;
