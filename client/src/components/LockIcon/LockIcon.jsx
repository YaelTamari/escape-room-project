import React from 'react';
import styles from './LockIcon.module.css';

/**
 * מנעול פליז קטן (SVG).
 * state: 'locked' (סגור) | 'opening' (אנימציית פתיחה: הקשת מתרוממת ומסתובבת) | 'open' (פתוח)
 * size:  'sm' (בשורת השלבים) | 'lg' (בחלונית ההצלחה)
 */
const LockIcon = ({ state = 'locked', size = 'sm', className = '' }) => (
    <svg
        className={`${styles.lock} ${styles[size]} ${styles[state]} ${className}`}
        viewBox="0 0 40 48"
        aria-hidden="true"
        focusable="false"
    >
        {/* הקשת (shackle): מסתובבת סביב הרגל הימנית שלה בזמן הפתיחה */}
        <path className={styles.shackle} d="M11 22 V14 a9 9 0 0 1 18 0 V22" />
        {/* גוף המנעול */}
        <rect className={styles.body} x="5" y="20" width="30" height="24" rx="5" />
        <rect className={styles.bodyShine} x="8" y="22.5" width="24" height="3" rx="1.5" />
        {/* חור המפתח */}
        <circle className={styles.keyhole} cx="20" cy="31" r="3.2" />
        <path className={styles.keyhole} d="M18.6 32.5 h2.8 l0.9 6 h-4.6 z" />
    </svg>
);

export default LockIcon;
