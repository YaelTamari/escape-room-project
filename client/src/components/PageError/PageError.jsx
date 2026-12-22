import React from 'react';
import { Link } from 'react-router-dom';
import Icon from '../Icon/Icon';
import styles from './PageError.module.css';

/**
 * מסך מסודר לעמוד שלא נטען: מה קרה, "נסו שוב" (אופציונלי) וקישור חזרה.
 * מוצג במקום תוכן העמוד, כדי שאף פעם לא תישאר שורת שגיאה לבד או טופס ריק.
 */
const PageError = ({ title = 'השער לא נפתח', message, backTo, backText, onRetry }) => (
    <section className={styles.card} role="alert">
        <Icon name="lock" size="xl" />
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.text}>{message}</p>
        <div className={styles.actions}>
            {onRetry && <button type="button" onClick={onRetry} className={styles.primary}>נסו שוב</button>}
            <Link to={backTo} className={styles.secondary}>{backText}</Link>
        </div>
    </section>
);

export default PageError;
