import { useLayoutEffect, useRef } from 'react';

// מעביר ערכים דינמיים (כמו תמונת רקע של חדר) ל-CSS כמשתני CSS על האלמנט,
// כך שכל העיצוב עצמו נשאר בקובץ ה-.module.css ולא כ-inline style ב-JSX.
//
// שימוש:
//   const ref = useCssVariables({ '--room-background': 'url("...")' });
//   <div ref={ref} className={styles.page}>   // ובקובץ ה-CSS: background-image: var(--room-background);
export const useCssVariables = (variables) => {
    const ref = useRef(null);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return;

        Object.entries(variables).forEach(([name, value]) => {
            if (value === null || value === undefined || value === '') {
                element.style.removeProperty(name);
            } else {
                element.style.setProperty(name, value);
            }
        });
    });

    return ref;
};

// עוטף כתובת ב-url("...") לשימוש במשתנה CSS
export const cssUrl = (url) => (url ? `url("${url}")` : null);
