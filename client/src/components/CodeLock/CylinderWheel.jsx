import React, { useState } from 'react';
import LockGlyph from './LockGlyph';
import { symbolLabel } from '../../utils/lockSymbols';
import { useCssVariables } from '../../hooks/useCssVariables';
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
// אנימציית הבדיקה (ליטושי 12ג-12ה): כמה סיבובים מלאים עד שהגלגל חוזר לסמל שהוזן
const SPIN_LOOPS = 2;
const CELL = 42;          // גובה תא ב-CSS (.cell)
const CENTER_SHIFT = 31;  // ההזזה שממרכזת את התא האמצעי (.strip)

/*
 * checking: בזמן שהשרת בודק את הקוד, הגלגל "מסתובב" מהר ונעצר בדיוק על הסמל שהוזן.
 *   רצועה ארוכה: [הקודם, הנוכחי, ...שני סיבובים מלאים..., הנוכחי, הבא], שגוללת למעלה בהאטה.
 *   כל גלגל נעצר מעט אחרי זה שלפניו (--spin-duration לפי index), כמו מנגנון אמיתי.
 */
const CylinderWheel = ({ symbols, current, onStep, index, total, disabled, checking = false }) => {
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

    const spinCells = checking
        ? [prev, ...Array.from({ length: n * SPIN_LOOPS + 1 }, (_, k) => symbols[(i + k) % n]), next]
        : [];
    const spinRef = useCssVariables({
        '--spin-end': `${-(CENTER_SHIFT + n * SPIN_LOOPS * CELL)}px`,
        '--spin-duration': `${0.85 + index * 0.1}s`
    });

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
                {checking ? (
                    <div ref={spinRef} className={`${styles.strip} ${styles.spinStrip}`}>
                        {spinCells.map((symbol, k) => (
                            <span key={k} className={`${styles.cell} ${k === spinCells.length - 2 ? styles.cellCurrent : ''}`}>
                                <LockGlyph symbol={symbol} />
                            </span>
                        ))}
                    </div>
                ) : (
                    <div key={`${current}-${direction}`} className={`${styles.strip} ${rollClass}`}>
                        <span className={`${styles.cell} ${styles.cellFaded}`}><LockGlyph symbol={prev} /></span>
                        <span className={`${styles.cell} ${styles.cellCurrent}`}><LockGlyph symbol={current} /></span>
                        <span className={`${styles.cell} ${styles.cellFaded}`}><LockGlyph symbol={next} /></span>
                    </div>
                )}
            </div>
            <button type="button" className={styles.wheelArrow} onClick={() => step(1)} disabled={disabled} tabIndex={-1} aria-hidden="true">
                <Chevron />
            </button>
        </div>
    );
};

export default CylinderWheel;
