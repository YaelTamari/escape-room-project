import React, { useMemo } from 'react';
import styles from './BrushText.module.css';

// מפרק טקסט ל"תווים כפי שהעין רואה אותם" (graphemes).
// חשוב לעברית: ניקוד וטעמים הם תווים נפרדים בקוד, ואסור לנתק אותם מהאות שלהם.
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter('he', { granularity: 'grapheme' })
    : null;
const splitGraphemes = (text) =>
    segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);

const PRESSURE_CLASSES = [styles.p0, styles.p1, styles.p2, styles.p3, styles.p4];
const BASELINE_CLASSES = ['', styles.up, '', styles.down, ''];

// "לחץ המכחול": גל חלק (שני סינוסים בתדרים שונים) ולא ערך אקראי לכל אות,
// כי ביד אמיתית הלחץ משתנה בהדרגה לאורך כמה אותיות.
// הפונקציה דטרמיניסטית: אותו טקסט תמיד נראה אותו דבר, גם אחרי רינדור מחדש.
const pressureAt = (i) => {
    const wave = Math.sin(i * 0.41) * 0.6 + Math.sin(i * 0.13 + 1.7) * 0.4;   // בין -1 ל-1
    return Math.min(4, Math.floor(((wave + 1) / 2) * 5));
};

const isLetter = (ch) => /\p{L}|\p{N}/u.test(ch);

/**
 * טקסט בכתב יד "מכחולי": עובי, כהות וגובה משתנים מאות לאות.
 * הכל ב-classes (BrushText.module.css), בלי inline styles.
 * קוראי מסך מקבלים את הטקסט המלא ברצף אחד (srOnly), והאותיות המעוצבות מוסתרות מהם.
 */
const BrushText = ({ text = '' }) => {
    const glyphs = useMemo(() => {
        const chars = splitGraphemes(text);
        return chars.map((ch, i) => {
            if (!isLetter(ch)) return { ch, key: i, plain: true };   // רווח, פיסוק וירידת שורה: בלי עיצוב

            const wordStart = i === 0 || !isLetter(chars[i - 1]);
            const wordEnd = i === chars.length - 1 || !isLetter(chars[i + 1]);
            const classes = [
                PRESSURE_CLASSES[pressureAt(i)],
                BASELINE_CLASSES[(i * 7 + 3) % BASELINE_CLASSES.length],
                wordStart ? styles.loaded : '',      // המכחול נטען בדיו בתחילת מילה
                wordEnd && !wordStart ? styles.lift : ''  // ובסוף מילה הוא מתרומם ומתייבש
            ].filter(Boolean).join(' ');
            return { ch, key: i, className: classes };
        });
    }, [text]);

    return (
        <>
            <span aria-hidden="true">
                {glyphs.map((g) => (g.plain ? g.ch : <span key={g.key} className={g.className}>{g.ch}</span>))}
            </span>
            <span className={styles.srOnly}>{text}</span>
        </>
    );
};

export default BrushText;
