import React, { useId } from 'react';
import { useCssVariables } from '../../hooks/useCssVariables';
import { formatClock, getTimePhase } from '../../hooks/useCountdown';
import styles from './Hourglass.module.css';

// הזכוכית: שתי בועות מעוגלות שמתחברות בצוואר צר (y=110). עקומות רכות, לא קווים ישרים
const GLASS_PATH =
    'M38 28 Q70 22 102 28 C107 62 96 90 74 106 Q70 110 74 114 ' +
    'C96 130 107 158 102 192 Q70 198 38 192 C33 158 44 130 66 114 ' +
    'Q70 110 66 106 C44 90 33 62 38 28 Z';

// החול העליון: פני השטח שקועים במרכז (החול "נשאב" אל הצוואר)
const SAND_TOP_PATH = 'M28 48 Q70 70 112 48 L112 110 L28 110 Z';
// החול התחתון: תלולית מעוגלת שגדלה מהמרכז
const SAND_PILE_PATH = 'M24 196 L24 176 C44 168 56 132 70 130 C84 132 96 168 116 176 L116 196 Z';

// גרגרי חול שנופלים בזרם. לכל גרגר השהיה וסטייה צדדית משלו (ב-CSS, לפי nth-child)
const GRAINS = [0, 1, 2, 3, 4, 5];

// עמוד מסובב מפליז: פיר דק עם חרוזים ו"אגרטל" באמצע
const Baluster = ({ x, gradientId, className }) => (
    <g className={className} fill={`url(#${gradientId})`}>
        <rect x={x - 2.5} y="22" width="5" height="176" rx="2.5" />
        <ellipse cx={x} cy="30" rx="5.5" ry="3.2" />
        <ellipse cx={x} cy="44" rx="4.2" ry="2.6" />
        <ellipse cx={x} cy="92" rx="4" ry="2.4" />
        <ellipse cx={x} cy="110" rx="6.5" ry="13" />
        <ellipse cx={x} cy="128" rx="4" ry="2.4" />
        <ellipse cx={x} cy="176" rx="4.2" ry="2.6" />
        <ellipse cx={x} cy="190" rx="5.5" ry="3.2" />
    </g>
);

// מכסה עץ עם פס פליז (למעלה או למטה)
const Cap = ({ y, flip, woodId, brassId, className }) => (
    <g className={className}>
        <rect x="4" y={flip ? y + 6 : y} width="132" height="12" rx="5" fill={`url(#${woodId})`} />
        <rect x="12" y={flip ? y : y + 10} width="116" height="7" rx="3" fill={`url(#${woodId})`} />
        <rect x="6" y={flip ? y + 9 : y + 4} width="128" height="2" rx="1" fill={`url(#${brassId})`} />
    </g>
);

const PHASE_LABELS = {
    calm: '',
    tense: 'הזמן אוזל',
    final: 'שניות אחרונות!',
    expired: 'הזמן נגמר'
};

/**
 * שעון חול עתיק ומונפש.
 * remainingSeconds / totalSeconds קובעים כמה חול נשאר למעלה.
 * החול זורם כל עוד running=true ונשאר זמן.
 * size: 'md' (ברירת מחדל) או 'sm' · finalSeconds: אופציונלי, כמו ב-useCountdown
 */
const Hourglass = ({ remainingSeconds, totalSeconds, running = true, size = 'md', showTime = true, finalSeconds }) => {
    const uid = useId().replace(/:/g, '');
    const ids = {
        glass: `glass-${uid}`,
        sand: `sand-${uid}`,
        wood: `wood-${uid}`,
        brass: `brass-${uid}`,
        glassTint: `tint-${uid}`,
        shine: `shine-${uid}`
    };

    const ratio = totalSeconds > 0 ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds)) : 0;
    const phase = getTimePhase(remainingSeconds, totalSeconds, finalSeconds);
    const isFlowing = running && phase !== 'expired';

    // כמות החול עוברת ל-CSS כמשתנה. העיצוב והאנימציה נמצאים ב-Hourglass.module.css
    const rootRef = useCssVariables({ '--sand-ratio': ratio.toFixed(4) });

    const classes = [
        styles.hourglass,
        styles[size],
        styles[phase],
        isFlowing ? styles.flowing : ''
    ].filter(Boolean).join(' ');

    const minutesLeft = Math.floor(Math.ceil(remainingSeconds) / 60);
    const secondsLeft = Math.ceil(remainingSeconds) % 60;

    return (
        <div
            ref={rootRef}
            className={classes}
            role="timer"
            aria-label={`שעון חול: נותרו ${minutesLeft} דקות ו-${secondsLeft} שניות`}
        >
            <svg className={styles.svg} viewBox="0 0 140 220" aria-hidden="true" focusable="false">
                <defs>
                    <clipPath id={ids.glass}>
                        <path d={GLASS_PATH} />
                    </clipPath>
                    <linearGradient id={ids.sand} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" className={styles.sandLight} />
                        <stop offset="100%" className={styles.sandDark} />
                    </linearGradient>
                    <linearGradient id={ids.wood} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" className={styles.woodLight} />
                        <stop offset="55%" className={styles.woodMid} />
                        <stop offset="100%" className={styles.woodDark} />
                    </linearGradient>
                    <linearGradient id={ids.brass} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" className={styles.brassDark} />
                        <stop offset="35%" className={styles.brassLight} />
                        <stop offset="60%" className={styles.brassMid} />
                        <stop offset="100%" className={styles.brassDark} />
                    </linearGradient>
                    <radialGradient id={ids.glassTint} cx="0.35" cy="0.3" r="0.9">
                        <stop offset="0%" className={styles.glassTintCenter} />
                        <stop offset="100%" className={styles.glassTintEdge} />
                    </radialGradient>
                    <linearGradient id={ids.shine} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" className={styles.shineEdge} />
                        <stop offset="50%" className={styles.shineCenter} />
                        <stop offset="100%" className={styles.shineEdge} />
                    </linearGradient>
                </defs>

                {/* עמוד אחורי כהה (עומק), ואז הזכוכית */}
                <Baluster x={70} gradientId={ids.brass} className={styles.backPost} />
                <path className={styles.glassBack} d={GLASS_PATH} fill={`url(#${ids.glassTint})`} />

                {/* החול, חתוך בדיוק לצורת הזכוכית */}
                <g clipPath={`url(#${ids.glass})`}>
                    <path className={styles.sandTop} d={SAND_TOP_PATH} fill={`url(#${ids.sand})`} />
                    <path className={styles.sandPile} d={SAND_PILE_PATH} fill={`url(#${ids.sand})`} />
                    {/* זרם וגרגרים: נעצרים בדיוק בראש התלולית (ראו --fall-len ב-CSS) */}
                    <line className={styles.stream} x1="70" y1="110" x2="70" y2="196" />
                    <g className={styles.grains}>
                        {GRAINS.map((grain) => (
                            <circle key={grain} className={styles.grain} cx="70" cy="110" r="0.9" />
                        ))}
                    </g>
                    <g className={styles.impact}>
                        <ellipse className={styles.splash} cx="70" cy="110" rx="3.2" ry="0.9" />
                    </g>
                </g>

                {/* מתאר הזכוכית, הברקות ונצנוץ */}
                <path className={styles.glassOutline} d={GLASS_PATH} />
                <path className={styles.highlight} d="M44 40 C42 62 50 82 62 96" stroke={`url(#${ids.shine})`} />
                <path className={styles.highlight} d="M46 182 C44 160 50 140 62 124" stroke={`url(#${ids.shine})`} />
                <ellipse className={styles.specular} cx="92" cy="44" rx="3" ry="6" />

                {/* עמודי פליז מעוטרים בצדדים */}
                <Baluster x={16} gradientId={ids.brass} className={styles.post} />
                <Baluster x={124} gradientId={ids.brass} className={styles.post} />

                {/* מכסי עץ עם פס פליז */}
                <Cap y={4} woodId={ids.wood} brassId={ids.brass} className={styles.cap} />
                <Cap y={198} flip woodId={ids.wood} brassId={ids.brass} className={styles.cap} />
            </svg>

            {showTime && (
                <div className={styles.readout}>
                    <span className={styles.time}>{formatClock(remainingSeconds)}</span>
                    {PHASE_LABELS[phase] && <span className={styles.phaseLabel}>{PHASE_LABELS[phase]}</span>}
                </div>
            )}
        </div>
    );
};

export default Hourglass;
