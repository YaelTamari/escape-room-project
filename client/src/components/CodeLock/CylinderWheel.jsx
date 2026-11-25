import React, { useState } from 'react';
import LockGlyph from './LockGlyph';
import { symbolLabel } from '../../utils/lockSymbols';
import styles from './CodeLock.module.css';

const Chevron = ({ up }) => (
    <svg viewBox="0 0 20 12" className={styles.chevron} aria-hidden="true" focusable="false">
        <path d={up ? 'M2 10 10 2l8 8' : 'M2 2l8 8 8-8'} />
    </svg>
);

/**
 * גלגל אחד במנעול הגלילים. מציג את הסמל הנוכחי (חרוט ובהיר) ואת השכנים שלו (דהויים).
 * בכל סיבוב ה"רצועה" נבנית מחדש (key) ומתגלגלת למקומה עם קפיץ קל, כמו גלגל מתכת אמיתי.
 * מקלדת: חץ למעלה / למטה. לחיצה על החצים מעל ומתחת.
 */
const CylinderWheel = ({ symbols, current, onStep, index, total, disabled }) => {
    const [direction, setDirection] = useState(0);   // 1 = הסמל הבא מגיע מלמטה, -1 = מלמעלה
    const n = symbols.length;
    const i = Math.max(0, symbols.indexOf(current));
    const prev = symbols[(i - 1 + n) % n];
    const next = symbols[(i + 1) % n];

    const step = (delta) => {
        if (disabled) return;
        setDirection(delta);
        onStep(delta);
    };

    const handleKey = (e) => {
        if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
        if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    };

    const rollClass = direction > 0 ? styles.rollFromBelow : direction < 0 ? styles.rollFromAbove : '';

    return (
        <div className={styles.wheelColumn}>
            <button type="button" className={styles.wheelArrow} onClick={() => step(-1)} disabled={disabled} tabIndex={-1} aria-hidden="true">
                <Chevron up />
            </button>
            <div
                className={styles.wheelWindow}
                role="spinbutton"
                tabIndex={disabled ? -1 : 0}
                aria-label={`גלגל ${index + 1} מתוך ${total}`}
                aria-valuetext={symbolLabel(current)}
                aria-valuenow={i}
                aria-valuemin={0}
                aria-valuemax={n - 1}
                onKeyDown={handleKey}
            >
                <div key={`${current}-${direction}`} className={`${styles.strip} ${rollClass}`}>
                    <span className={`${styles.cell} ${styles.cellFaded}`}><LockGlyph symbol={prev} /></span>
                    <span className={`${styles.cell} ${styles.cellCurrent}`}><LockGlyph symbol={current} /></span>
                    <span className={`${styles.cell} ${styles.cellFaded}`}><LockGlyph symbol={next} /></span>
                </div>
            </div>
            <button type="button" className={styles.wheelArrow} onClick={() => step(1)} disabled={disabled} tabIndex={-1} aria-hidden="true">
                <Chevron />
            </button>
        </div>
    );
};

export default CylinderWheel;
