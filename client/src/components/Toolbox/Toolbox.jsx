import React, { useEffect, useRef, useState } from 'react';
import { UI_ICONS, toolIconFor } from './toolIcons';
import styles from './Toolbox.module.css';

/**
 * תיבת הכלים בחדר: תיבת אוצר סגורה בצד (ובמובייל בפס העליון), עם תג זהב של מספר הכלים בשלב.
 * - לחיצה על התיבה: צליל פתיחת תיבת עץ, זוהר זהב מעליה, והכלים "צפים" ממנה למעלה אחד אחרי השני.
 * - לחיצה על כלי: נפתח החלון שלו, שאר הכלים חוזרים לתיבה, והכלי האחרון נשאר "בחוץ" ליד התיבה לגישה מהירה
 *   (עם כפתור קטן להחזיר אותו פנימה). לחיצה נוספת על התיבה פותחת / סוגרת.
 *
 * elements: אלמנטי השלב · onUse(element) · playSfx · isUnlocked(element): למנעול שכבר נפתח
 */
const Toolbox = ({ elements, onUse, playSfx }) => {
    const [open, setOpen] = useState(false);
    const [pinnedId, setPinnedId] = useState(null);
    const rootRef = useRef(null);

    const pinned = elements.find(el => el.id === pinnedId) || null;

    // לחיצה מחוץ לתיבה, או Esc, סוגרים אותה
    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', onDown);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown);
            window.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const toggle = () => {
        if (!open) playSfx?.('chestOpen');
        setOpen(o => !o);
    };

    const use = (el) => {
        setOpen(false);
        setPinnedId(el.id);
        onUse(el);
    };

    if (elements.length === 0) return null;

    return (
        <div ref={rootRef} className={`${styles.toolbox} ${open ? styles.open : ''}`}>
            {/* הכלים שצפים מהתיבה */}
            {open && (
                <ul className={styles.tools} aria-label="הכלים בתיבה">
                    {elements.map((el, i) => (
                        <li key={el.id} className={styles.toolItem} data-index={i}>
                            <ToolCard element={el} index={i} onClick={() => use(el)} />
                        </li>
                    ))}
                </ul>
            )}

            <div className={styles.base}>
                <button type="button" className={styles.chest} onClick={toggle} aria-expanded={open}
                    aria-label={open ? 'סגירת תיבת הכלים' : `פתיחת תיבת הכלים (${elements.length} כלים)`}>
                    <span className={styles.glow} aria-hidden="true" />
                    {/* תיבה סגורה / פתוחה: אותו רוחב, והתיבה הפתוחה (הגבוהה יותר) "גולשת" למעלה כדי שהפריסה לא תקפוץ */}
                    <img src={open ? UI_ICONS.chestOpen : UI_ICONS.chest} alt=""
                        className={`${styles.chestImage} ${open ? styles.chestImageOpen : ''}`} draggable="false" />
                    <span className={styles.badge} aria-hidden="true">{elements.length}</span>
                    <span className={styles.chestLabel}>תיבת כלים</span>
                </button>

                {/* הכלי האחרון שהשתמשו בו: נשאר בחוץ לגישה מהירה */}
                {pinned && !open && (
                    <div className={styles.pinned}>
                        <ToolCard element={pinned} small onClick={() => onUse(pinned)} />
                        <button type="button" className={styles.returnButton} onClick={() => setPinnedId(null)}
                            aria-label={`החזרת ${pinned.button_label} לתיבה`} title="החזרה לתיבה">↩</button>
                    </div>
                )}
            </div>
        </div>
    );
};

/** כרטיס של כלי אחד: ריבוע מעוגל עם האייקון והשם */
const ToolCard = ({ element, index = 0, small = false, onClick }) => {
    const ref = useRef(null);
    useEffect(() => { ref.current?.style.setProperty('--i', index); }, [index]);
    const unlocked = element.element_type === 'lock' && element.unlocked;
    return (
        <button ref={ref} type="button" onClick={onClick} className={`${styles.card} ${small ? styles.cardSmall : ''}`}
            aria-label={`${element.button_label}${unlocked ? ' (נפתח)' : ''}`}>
            <img src={toolIconFor(element.element_type)} alt="" className={styles.cardIcon} draggable="false" />
            <span className={styles.cardLabel}>{element.button_label}</span>
            {unlocked && <span className={styles.cardMark} aria-hidden="true">✓</span>}
        </button>
    );
};

export default Toolbox;
