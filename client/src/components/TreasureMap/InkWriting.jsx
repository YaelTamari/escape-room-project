import React, { useLayoutEffect, useMemo, useRef } from 'react';
import styles from './InkWriting.module.css';

// פירוק לאותיות "אמיתיות" (גרפמות): אות עם ניקוד או אימוג'י נשארים יחידה אחת
const splitLetters = (text) => {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        return Array.from(new Intl.Segmenter('he', { granularity: 'grapheme' }).segment(text), s => s.segment);
    }
    return Array.from(text);
};

/**
 * טקסט שנכתב בדיו אות אחרי אות, מהר (ליטושי 12ג-12ה): תוויות על המפה, קוד חרוט ומילה ליד X.
 * כל אות היא span קטן עם השהיה משלה: start + index × step (משתני CSS --i, --start, --step).
 * הסדר הוא הסדר הלוגי של הטקסט, ולכן עברית נכתבת מימין לשמאל ומספרים משמאל לימין, באופן טבעי.
 *
 * text · start: שניות עד האות הראשונה · step: שניות בין אות לאות · className: הפונט והצבע מבחוץ
 */
const InkWriting = ({ text, start = 0, step = 0.045, className = '' }) => {
    const letters = useMemo(() => splitLetters(String(text || '')), [text]);
    const ref = useRef(null);

    // אינדקס לכל אות כמשתנה CSS (בלי inline style ב-JSX), ותזמון כללי על העוטף
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.style.setProperty('--start', `${start}s`);
        el.style.setProperty('--step', `${step}s`);
        Array.from(el.children).forEach((child, i) => child.style.setProperty('--i', i));
    }, [letters, start, step]);

    return (
        <span ref={ref} className={`${styles.writing} ${className}`} dir="auto" aria-label={text} role="text">
            {letters.map((ch, i) => (
                <span key={i} className={ch.trim() ? styles.letter : styles.space} aria-hidden="true">{ch}</span>
            ))}
        </span>
    );
};

export default InkWriting;
