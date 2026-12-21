import React, { useId } from 'react';
import CylinderWheel from './CylinderWheel';
import CompassDial from './CompassDial';
import { SYMBOL_SETS, codeDirection } from '../../utils/lockSymbols';
import styles from './CodeLock.module.css';

// חלקיקי אבק זהב בפתיחה (כמו במנעול סיום השלב). הכיוון של כל אחד ב-CSS (nth-child)
const DUST = Array.from({ length: 14 }, (_, i) => i);

/**
 * מנעול קודן מזהב מוברש: מנעול גלילים או חוגת מצפן, עם קשת מעל.
 *
 * variant:   'cylinder' | 'compass'
 * symbolSet: 'digits' | 'letters' | 'symbols' · length: 3–6
 * value:     הקוד הנוכחי (מערך סמלים). בגלילים תמיד באורך מלא, בחוגה נבנה סמל אחרי סמל
 * onChange(value) · onTurn(): נקרא בכל סיבוב (לצליל נקישה)
 * status:    'idle' | 'checking' (המנגנון "בודק": הגלגלות מסתובבות / החוגה מתכיילת) | 'opening' (הקשת עולה, זוהר ואבק זהב) | 'open'
 * shaking:   רטט קוד שגוי. onShakeEnd נקרא בסוף האנימציה, כדי שאפשר יהיה להפעיל אותה שוב
 * disabled:  לא ניתן לסובב (למשל בזמן בדיקה בשרת או בנעילה)
 */
const CodeLock = ({ variant = 'cylinder', symbolSet = 'digits', length = 4, value, onChange, onTurn, status = 'idle', shaking = false, onShakeEnd, disabled = false }) => {
    const gradientId = `codelock-shackle-${useId().replace(/:/g, '')}`;
    const symbols = SYMBOL_SETS[symbolSet] || SYMBOL_SETS.digits;
    const checking = status === 'checking';
    const locked = status === 'idle' || checking;

    const stepWheel = (index, delta) => {
        const current = symbols.indexOf(value[index]);
        const nextSymbol = symbols[(current + delta + symbols.length) % symbols.length];
        const next = [...value];
        next[index] = nextSymbol;
        onChange(next);
        onTurn?.();
    };

    const classes = [
        styles.lock,
        styles[variant],
        styles[`status_${status}`],
        shaking ? styles.shaking : ''
    ].filter(Boolean).join(' ');

    return (
        <div className={classes} onAnimationEnd={(e) => { if (e.target === e.currentTarget && shaking) onShakeEnd?.(); }}>
            <div className={styles.halo} aria-hidden="true" />

            {/* הקשת: גליל זהב שעולה בקו ישר בפתיחה */}
            <svg className={styles.shackle} viewBox="0 0 120 80" aria-hidden="true" focusable="false">
                <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" className={styles.stopDeep} />
                        <stop offset="35%" className={styles.stopLight} />
                        <stop offset="60%" className={styles.stopMid} />
                        <stop offset="100%" className={styles.stopDeep} />
                    </linearGradient>
                </defs>
                <path className={styles.shackleBar} d="M28 80 V44 a32 32 0 0 1 64 0 V80" stroke={`url(#${gradientId})`} />
                <path className={styles.shackleShine} d="M31.5 62 V44 a28.5 28.5 0 0 1 20 -27" />
            </svg>

            {/* גוף המנעול: זהב מוברש עם קצה משופע. בפנים: הגלגלות או החוגה */}
            <div className={styles.body}>
                {variant === 'compass' ? (
                    <CompassDial symbols={symbols} value={value} length={length} onChange={onChange} onTurn={onTurn} disabled={disabled || checking || !locked} checking={checking} direction={codeDirection(symbolSet)} />
                ) : (
                    <div className={styles.wheels} dir={codeDirection(symbolSet)}>
                        {value.map((symbol, i) => (
                            <CylinderWheel
                                key={i}
                                index={i}
                                total={length}
                                symbols={symbols}
                                current={symbol}
                                onStep={(delta) => stepWheel(i, delta)}
                                disabled={disabled || checking || !locked}
                                checking={checking}
                            />
                        ))}
                    </div>
                )}
            </div>

            {(status === 'opening' || status === 'open') && (
                <div className={styles.dust} aria-hidden="true">
                    {DUST.map(i => <span key={i} className={i % 4 === 0 ? styles.spark : styles.mote} />)}
                </div>
            )}
        </div>
    );
};

export default CodeLock;
