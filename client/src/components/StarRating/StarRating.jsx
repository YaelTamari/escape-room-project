import React from 'react';
import styles from './StarRating.module.css';

// כוכב: חמישה קצוות עם פאה בהירה (צד שמאל-עליון) ופאה כהה, כך שהוא נראה כמו זהב יצוק ולא כמו אייקון שטוח
const Star = ({ full }) => (
    <svg className={`${styles.star} ${full ? styles.full : styles.empty}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path className={styles.base} d="M12 1.8 l3 6.4 7 .8 -5.2 4.8 1.4 6.9 -6.2 -3.5 -6.2 3.5 1.4 -6.9 -5.2 -4.8 7 -.8 z" />
        {full && <path className={styles.facet} d="M12 1.8 l3 6.4 -3 4.1 z M1.8 9 l7 -.8 3.2 4.1 z" />}
        {full && <circle className={styles.glint} cx="9.6" cy="7.6" r="0.9" />}
    </svg>
);

/**
 * שלושה כוכבי זהב.
 * stars: כמה מלאים (0–3) · size: 'sm' (כרטיס) | 'lg' (מסך סיום)
 * animated: הופעה אחד אחרי השני ונצנוץ (במסך הסיום)
 */
const StarRating = ({ stars = 0, size = 'sm', animated = false, label }) => (
    <span
        className={`${styles.rating} ${styles[size]} ${animated ? styles.animated : ''}`}
        role="img"
        aria-label={label || `${stars} מתוך 3 כוכבים`}
    >
        {/* בדף RTL הכוכב הראשון מופיע מימין, ומשם הם "נדלקים" אחד אחרי השני */}
        <Star full={stars >= 1} />
        <Star full={stars >= 2} />
        <Star full={stars >= 3} />
    </span>
);

export default StarRating;
