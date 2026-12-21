import React from 'react';
import styles from './GemStone.module.css';

/**
 * אבן חן מלוטשת: חיתוך "בריליאנט" במבט מלמעלה, עם פאות אור וצל ומסגרת זהב דקה.
 * משותפת לכרטיסי הלובי ולכרטיסי הדשבורד.
 * tone: 'sapphire' (כחול) | 'gold' (זהב) | 'garnet' (אדום כהה)
 * className: מיקום וזוהר בריחוף, נקבעים בקומפוננטה שמשתמשת באבן
 */
const GemStone = ({ tone = 'sapphire', className = '' }) => (
    <svg className={`${styles.gem} ${styles[tone]} ${className}`} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        {/* מסגרת זהב דקה (השיבוץ) */}
        <path className={styles.bezel} d="M16 1.5 L30.5 16 L16 30.5 L1.5 16 Z" />
        {/* גוף האבן */}
        <path className={styles.body} d="M16 4 L28 16 L16 28 L4 16 Z" />
        {/* פאות סביב ה"שולחן": גוונים שקופים מעל צבע הבסיס, כך שאותו ציור מתאים לכל צבע */}
        <path className={styles.facetBright} d="M16 4 L22 10 L16 11 Z" />
        <path className={styles.facetLight} d="M16 4 L10 10 L16 11 Z" />
        <path className={styles.facetLight} d="M28 16 L22 10 L21 16 Z" />
        <path className={styles.facetMid} d="M4 16 L10 10 L11 16 Z" />
        <path className={styles.facetDark} d="M28 16 L22 22 L21 16 Z" />
        <path className={styles.facetMid} d="M4 16 L10 22 L11 16 Z" />
        <path className={styles.facetDeep} d="M16 28 L22 22 L16 21 Z" />
        <path className={styles.facetDark} d="M16 28 L10 22 L16 21 Z" />
        {/* השולחן (הפאה השטוחה העליונה) וקווי החיתוך */}
        <path className={styles.table} d="M16 11 L21 16 L16 21 L11 16 Z" />
        <path className={styles.cuts} d="M16 4 V11 M28 16 H21 M16 28 V21 M4 16 H11 M10 10 L11 16 M22 10 L21 16 M10 22 L11 16 M22 22 L21 16" />
        {/* ניצוץ קטן של אור */}
        <path className={styles.sparkle} d="M13 8.2 l.7 1.6 1.6 .7 -1.6 .7 -.7 1.6 -.7 -1.6 -1.6 -.7 1.6 -.7 z" />
    </svg>
);

export default GemStone;
