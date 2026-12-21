import React, { useContext } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthContext } from '../../context/auth';
import Icon from '../../components/Icon/Icon';
import styles from './NotFound.module.css';

/**
 * עמוד 404: "השער לא נמצא". מוצג לכל כתובת שלא קיימת (Route path="*").
 * הכפתור מחזיר למקום הנכון: ללובי (שחקן או מנהלת), או להתחברות אם אין משתמש מחובר.
 */
const NotFound = () => {
    const { user } = useContext(AuthContext);
    const { pathname } = useLocation();
    const home = user ? '/lobby' : '/login';

    return (
        <main className={styles.page}>
            <section className={styles.card} aria-labelledby="not-found-title">
                <Icon name="lock" size="xl" className={styles.lock} />
                <p className={styles.code} aria-hidden="true">404</p>
                <h1 id="not-found-title" className={styles.title}>השער לא נמצא</h1>
                <p className={styles.text}>
                    חיפשנו בכל המסדרונות, מאחורי כל מדף ובתוך כל תיבה, אבל השער הזה לא קיים.
                    אולי הקישור שגוי, ואולי החדר כבר נסגר.
                </p>
                <p className={styles.path} dir="ltr">{pathname}</p>
                <Link to={home} className={styles.homeButton}>
                    <Icon name="castle" /> {user ? 'חזרה ללובי' : 'למסך הכניסה'}
                </Link>
            </section>
        </main>
    );
};

export default NotFound;
