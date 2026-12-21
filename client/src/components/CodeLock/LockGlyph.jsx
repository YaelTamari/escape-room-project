import React from 'react';
import { GLYPH_PATHS } from './glyphPaths';
import styles from './CodeLock.module.css';

/**
 * סמל אחד בגלגל או בחוגה: ספרה / אות כטקסט חרוט, או סמל עתיק כ-SVG בקווי זהב דקים.
 * className: גודל וצבע נוספים מהקומפוננטה שמשתמשת בו.
 */
const LockGlyph = ({ symbol, className = '' }) => {
    if (GLYPH_PATHS[symbol]) {
        return (
            <svg className={`${styles.glyphIcon} ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {GLYPH_PATHS[symbol]}
            </svg>
        );
    }
    return <span className={`${styles.glyphText} ${className}`} aria-hidden="true">{symbol}</span>;
};

export default LockGlyph;
