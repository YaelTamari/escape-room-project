import React from 'react';
import styles from './ParchmentSurface.module.css';

/**
 * קלף חרוך וקרוע — המשטח המשותף של המגילה (ScrollPopup) ושל המפה (TreasureMap).
 * הקלף עצמו הוא שכבת ::before עם פילטר "קרוע", כך שהתוכן שמעליו (טקסט, איורים) נשאר חד.
 *
 * className: עיצוב נוסף מהקומפוננטה שמשתמשת בו (ריווח, אנימציית פריסה)
 * שאר ה-props (למשל onAnimationEnd) עוברים ל-div.
 */
const ParchmentSurface = ({ className = '', children, ...rest }) => (
    <div className={`${styles.surface} ${className}`} {...rest}>
        {/* פילטר ה-SVG שיוצר קצוות קרועים בכל ארבעת הצדדים של הקלף.
            אם שני קלפים פתוחים יחד (מגילה מעל מפה), יש שני פילטרים זהים עם אותו id, וזה לא מזיק */}
        <svg className={styles.defs} aria-hidden="true" focusable="false">
            <filter id="parchment-torn-edges" x="-6%" y="-6%" width="112%" height="112%">
                <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="4" seed="7" result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="R" yChannelSelector="G" />
            </filter>
        </svg>
        {children}
    </div>
);

export default ParchmentSurface;
