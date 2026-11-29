import styles from './TreasureMap.module.css';

/**
 * פילטר SVG לכתב חרוט וחרוך על קלף ישן.
 * מרנדרים פעם אחת בדף, וב-CSS משתמשים ב- filter: url(#engraved-ink)
 */
const EngravedInkFilter = () => (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className={styles.defs}>
        <defs>
            <filter id="engraved-ink" x="-15%" y="-30%" width="130%" height="160%" colorInterpolationFilters="sRGB">
                {/* 1. קצוות מכורסמים: רעש בינוני שמעוות את קווי האותיות */}
                <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="7" result="edgeNoise" />
                <feDisplacementMap in="SourceGraphic" in2="edgeNoise" scale="3" xChannelSelector="R" yChannelSelector="G" result="rough" />

                {/* 2. ניקוב: רעש עדין והפיכתו לנקודות חדות, ואז "חיתוך" שלהן מתוך הדיו */}
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="3" result="grain" />
                <feColorMatrix in="grain" type="matrix"
                    values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -9 5.2" result="holes" />
                <feComposite in="rough" in2="holes" operator="in" result="pitted" />

                {/* 3. שוליים חרוכים: הרחבה וטשטוש של צורת האותיות, בצבע פחם */}
                <feMorphology in="rough" operator="dilate" radius="0.8" result="spread" />
                <feGaussianBlur in="spread" stdDeviation="1.3" result="soft" />
                <feFlood floodColor="#24110a" floodOpacity="0.85" />
                <feComposite in2="soft" operator="in" result="char" />

                {/* החריכה מתחת, והדיו המנוקב מעליה */}
                <feMerge>
                    <feMergeNode in="char" />
                    <feMergeNode in="pitted" />
                </feMerge>
            </filter>
        </defs>
    </svg>
);

export default EngravedInkFilter;