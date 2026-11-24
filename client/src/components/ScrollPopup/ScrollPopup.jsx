import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import BrushText from './BrushText';
import styles from './ScrollPopup.module.css';

// סף אורך הטקסט שקובע את גודל הפונט ואת היישור
const SHORT_TEXT_MAX = 60;
const MEDIUM_TEXT_MAX = 420;
const CLOSE_ANIMATION_MS = 450;

const getLengthClass = (text) => {
    const length = (text || '').trim().length;
    if (length <= SHORT_TEXT_MAX) return styles.short;
    if (length <= MEDIUM_TEXT_MAX) return styles.medium;
    return styles.long;
};

const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * מגילת קלף נפרשת: חלונית לחידות ולסיפור.
 * title   - כותרת המגילה (תווית הכפתור שהמנהלת הגדירה)
 * text    - תוכן המגילה (ירידות שורה נשמרות)
 * onClose - נקרא אחרי אנימציית הגלילה בחזרה
 */
const ScrollPopup = ({ title, text, onClose }) => {
    const titleId = useId();
    const bodyRef = useRef(null);
    const sealRef = useRef(null);
    const previouslyFocused = useRef(null);

    const [isClosing, setIsClosing] = useState(false);
    const [hasMoreBelow, setHasMoreBelow] = useState(false);
    const closedRef = useRef(false);

    // onClose נקרא פעם אחת בלבד, גם אם גם האנימציה וגם הטיימר הגיבוי מסתיימים
    const finishClose = useCallback(() => {
        if (closedRef.current) return;
        closedRef.current = true;
        onClose();
    }, [onClose]);

    const requestClose = useCallback(() => {
        if (isClosing) return;
        if (prefersReducedMotion()) { finishClose(); return; }
        setIsClosing(true);
    }, [isClosing, finishClose]);

    // הסגירה מתבצעת כשאנימציית הגלילה בחזרה מסתיימת (animationend),
    // עם טיימר גיבוי למקרה שהאנימציה לא רצה (למשל בטאב ברקע)
    useEffect(() => {
        if (!isClosing) return undefined;
        const fallback = setTimeout(finishClose, CLOSE_ANIMATION_MS + 250);
        return () => clearTimeout(fallback);
    }, [isClosing, finishClose]);

    const handlePaperAnimationEnd = (e) => {
        if (isClosing && e.target === e.currentTarget) finishClose();
    };

    // מיקוד בחותם בפתיחה, והחזרת המיקוד למקום הקודם בסגירה
    useEffect(() => {
        previouslyFocused.current = document.activeElement;
        sealRef.current?.focus({ preventScroll: true });
        return () => previouslyFocused.current?.focus?.({ preventScroll: true });
    }, []);

    // סגירה ב-Esc
    useEffect(() => {
        const handleKey = (e) => { if (e.key === 'Escape') requestClose(); };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [requestClose]);

    // דהייה בתחתית רק כשיש עוד טקסט לגלול
    const updateFade = useCallback(() => {
        const el = bodyRef.current;
        if (!el) return;
        setHasMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    }, []);

    useLayoutEffect(() => {
        updateFade();
        const el = bodyRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(updateFade);
        observer.observe(el);
        return () => observer.disconnect();
    }, [text, updateFade]);

    const lengthClass = getLengthClass(text);

    return (
        <div
            className={`${styles.overlay} ${isClosing ? styles.overlayClosing : ''}`}
            onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}
        >
            {/* פילטר ה-SVG שיוצר קצוות קרועים בכל ארבעת הצדדים של הקלף */}
            <svg className={styles.svgDefs} aria-hidden="true" focusable="false">
                <filter id="scroll-torn-edges" x="-6%" y="-6%" width="112%" height="112%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="4" seed="7" result="noise" />
                    <feDisplacementMap in="SourceGraphic" in2="noise" scale="18" xChannelSelector="R" yChannelSelector="G" />
                </filter>
                {/* חספוס עדין של קצוות האותיות: דיו שהתפשט מעט בסיבי הקלף (הוגבר מעט ל-1.2 בשביל מראה המכחול) */}
                <filter id="scroll-ink-rough" x="-2%" y="-2%" width="104%" height="104%">
                    <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3" result="fibers" />
                    <feDisplacementMap in="SourceGraphic" in2="fibers" scale="1.2" xChannelSelector="R" yChannelSelector="G" />
                </filter>
            </svg>

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={`${styles.scroll} ${isClosing ? styles.scrollClosing : ''}`}
            >
                <div className={styles.paper} onAnimationEnd={handlePaperAnimationEnd}>
                    <h2 id={titleId} className={styles.title}>{title || 'מגילה עתיקה'}</h2>
                    <div className={styles.ornament} aria-hidden="true">❦ ✦ ❦</div>

                    <div
                        ref={bodyRef}
                        onScroll={updateFade}
                        tabIndex={hasMoreBelow ? 0 : -1}
                        className={`${styles.body} ${lengthClass} ${hasMoreBelow ? styles.fade : ''}`}
                    >
                        {/* כתב יד במכחול: עובי וכהות משתנים מאות לאות */}
                        <BrushText text={text} />
                    </div>

                    <button
                        ref={sealRef}
                        type="button"
                        onClick={requestClose}
                        className={styles.seal}
                        aria-label="סגירת המגילה"
                    >
                        <span className={styles.sealRing} aria-hidden="true" />
                        <span className={styles.sealWord} aria-hidden="true">סגור</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ScrollPopup;
