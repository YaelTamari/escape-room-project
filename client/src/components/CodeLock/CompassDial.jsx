import React, { useRef, useState } from 'react';
import { GLYPH_PATHS } from './glyphPaths';
import LockGlyph from './LockGlyph';
import { symbolLabel } from '../../utils/lockSymbols';
import { useCssVariables } from '../../hooks/useCssVariables';
import styles from './CodeLock.module.css';

const CENTER = 100;
const SYMBOL_RADIUS = 72;

// זווית (במעלות) של נקודה ביחס למרכז החוגה. 0 = למעלה, בכיוון השעון
const angleOf = (rect, x, y) => {
    const dx = x - (rect.left + rect.width / 2);
    const dy = y - (rect.top + rect.height / 2);
    return (Math.atan2(dx, -dy) * 180) / Math.PI;
};

/**
 * חוגת מצפן עתיקה. מסובבים את החוגה עד שהסמל הרצוי מתחת למחוג (למעלה), ולוחצים "קבע".
 * כך נבנה הקוד סמל אחרי סמל. סיבוב: גרירה, כפתורים, או חיצים במקלדת (Enter = קבע, Backspace = מחק).
 *
 * value: הסמלים שנקבעו עד עכשיו · length: כמה סמלים בקוד · onChange(value) · onTurn(): לצליל נקישה
 */
// checking: בזמן בדיקת הקוד בשרת החוגה עושה "סיבוב כיול" מהיר (שני סיבובים מלאים) וחוזרת לאותה זווית
const CompassDial = ({ symbols, value, length, onChange, onTurn, disabled, checking = false, direction = 'ltr' }) => {
    const n = symbols.length;
    const step = 360 / n;
    // הסיבוב נשמר כמספר מצטבר (ולא 0–360), כדי שהחוגה לא "תסתובב אחורה" כשעוברים מ-350 ל-0
    const [rotation, setRotation] = useState(0);
    const dragRef = useRef(null);

    const selectedIndex = ((Math.round(-rotation / step) % n) + n) % n;
    const selected = symbols[selectedIndex];
    const dialRef = useCssVariables({ '--dial-rotation': `${rotation}deg` });

    const turn = (delta) => {
        if (disabled) return;
        setRotation(r => r - delta * step);
        onTurn?.();
    };

    const commit = () => {
        if (disabled || value.length >= length) return;
        onChange([...value, selected]);
    };

    const removeLast = () => {
        if (disabled || value.length === 0) return;
        onChange(value.slice(0, -1));
    };

    const handleKey = (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); turn(1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); turn(-1); }
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Backspace') { e.preventDefault(); removeLast(); }
    };

    // גרירה: הזווית של האצבע ביחס למרכז קובעת את הסיבוב, ומיד "ננעלת" על הסמל הקרוב
    const onPointerDown = (e) => {
        if (disabled) return;
        const rect = e.currentTarget.getBoundingClientRect();
        dragRef.current = { rect, startAngle: angleOf(rect, e.clientX, e.clientY), startRotation: rotation };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        let delta = angleOf(drag.rect, e.clientX, e.clientY) - drag.startAngle;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        const snapped = Math.round((drag.startRotation + delta) / step) * step;
        if (snapped !== rotation) {
            setRotation(snapped);
            onTurn?.();
        }
    };

    const onPointerUp = () => { dragRef.current = null; };

    return (
        <div className={styles.compass}>
            <div
                ref={dialRef}
                className={styles.dialFrame}
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label="חוגת המצפן: חיצים לסיבוב, Enter לקביעת הסמל"
                aria-valuetext={symbolLabel(selected)}
                aria-valuenow={selectedIndex}
                aria-valuemin={0}
                aria-valuemax={n - 1}
                onKeyDown={handleKey}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                <svg className={styles.dialSvg} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
                    {/* טבעת חיצונית קבועה ומחוג למעלה */}
                    <circle className={styles.dialRim} cx={CENTER} cy={CENTER} r="97" />
                    <path className={styles.dialPointer} d="M100 1 L108 14 L92 14 Z" />

                    {/* החלק המסתובב: פני החוגה, שנתות, סמלים ושושנת רוחות גיאומטרית */}
                    <g className={`${styles.dialRotor} ${checking ? styles.dialCalibrating : ''}`}>
                        <circle className={styles.dialFace} cx={CENTER} cy={CENTER} r="90" />
                        <circle className={styles.dialInnerRing} cx={CENTER} cy={CENTER} r="56" />
                        {symbols.map((symbol, i) => (
                            <g key={symbol} transform={`rotate(${i * step} ${CENTER} ${CENTER})`}>
                                <path className={styles.dialTick} d="M100 12 V20" />
                                {GLYPH_PATHS[symbol] ? (
                                    <svg x={CENTER - 9} y={CENTER - SYMBOL_RADIUS - 9} width="18" height="18" viewBox="0 0 24 24" className={styles.dialGlyphIcon}>
                                        {GLYPH_PATHS[symbol]}
                                    </svg>
                                ) : (
                                    <text x={CENTER} y={CENTER - SYMBOL_RADIUS + 5} className={`${styles.dialGlyphText} ${n > 12 ? styles.dialGlyphSmall : ''}`}>
                                        {symbol}
                                    </text>
                                )}
                            </g>
                        ))}
                        {/* שושנת רוחות: שני מעוינים מוצלבים, קווים נקיים בלבד */}
                        <path className={styles.roseMain} d="M100 52 L108 100 L100 148 L92 100 Z" />
                        <path className={styles.roseMain} d="M52 100 L100 92 L148 100 L100 108 Z" />
                        <path className={styles.roseLight} d="M100 52 L108 100 L100 100 Z M148 100 L100 108 L100 100 Z" />
                        <circle className={styles.roseHub} cx={CENTER} cy={CENTER} r="7" />
                    </g>
                </svg>
            </div>

            <div className={styles.dialControls}>
                <button type="button" className={styles.dialButton} onClick={() => turn(-1)} disabled={disabled} aria-label="סיבוב ימינה">↻</button>
                <button type="button" className={`${styles.dialButton} ${styles.dialSet}`} onClick={commit} disabled={disabled || value.length >= length}>
                    קבע <LockGlyph symbol={selected} className={styles.dialSetGlyph} />
                </button>
                <button type="button" className={styles.dialButton} onClick={() => turn(1)} disabled={disabled} aria-label="סיבוב שמאלה">↺</button>
            </div>

            {/* הסמלים שנקבעו עד עכשיו */}
            <div className={styles.slots} dir={direction} aria-label={`נקבעו ${value.length} מתוך ${length}`}>
                {Array.from({ length }, (_, i) => (
                    <span key={i} className={`${styles.slot} ${value[i] ? styles.slotFilled : ''}`}>
                        {value[i] && <LockGlyph symbol={value[i]} />}
                    </span>
                ))}
                <button type="button" className={styles.slotErase} onClick={removeLast} disabled={disabled || value.length === 0} aria-label="מחיקת הסמל האחרון">⌫</button>
            </div>
        </div>
    );
};

export default CompassDial;
