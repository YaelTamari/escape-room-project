import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/auth';
import SoundToggle from '../SoundToggle/SoundToggle';
import ProfileModal from '../Profile/ProfileModal';
import styles from './Navbar.module.css';
import Icon from '../Icon/Icon';

const Navbar = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [menuOpen, setMenuOpen] = useState(false);       // תפריט ההמבורגר (מובייל)
    const [profileOpen, setProfileOpen] = useState(false); // "האזור שלי"

    const isDeveloper = user?.role === 'developer';
    // מנהל/ת שנכנס/ה ללובי או למשחק כדי לבדוק חדרים מקבל/ת דרך מהירה חזרה
    const isOutsideStudio = !pathname.startsWith('/developer') && !pathname.startsWith('/manage-room');
    const isInGame = pathname.startsWith('/play/');

    // הגובה האמיתי של ה-Navbar עובר ל-CSS כמשתנה גלובלי (--navbar-height).
    // במובייל הוא שורה אחת (כ-56px). התפריט הנפתח מרחף מעל העמוד, ולכן לא נכלל בגובה
    const barRef = useRef(null);
    useLayoutEffect(() => {
        const bar = barRef.current;
        if (!bar) return undefined;
        const publish = () => document.documentElement.style.setProperty('--navbar-height', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
        publish();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(publish);
        // border-box: גם שינוי ב-padding (שוליים בטוחים בסיבוב הטלפון) מעדכן את הגובה
        observer.observe(bar, { box: 'border-box' });
        return () => observer.disconnect();
    }, []);

    // מעבר עמוד או Esc סוגרים את התפריט
    useEffect(() => { setMenuOpen(false); }, [pathname]);
    useEffect(() => {
        if (!menuOpen) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [menuOpen]);

    const go = (path) => { setMenuOpen(false); navigate(path); };
    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <nav className={styles.navbar}>
            <div ref={barRef} className={styles.bar}>
                <div className={styles.logoContainer}>
                    <h2 className={styles.logo}>
                        {isDeveloper ? ' סטודיו מפתחים' : 'EscapeMaster'}
                    </h2>
                </div>

                {/* במובייל: רק השם והנקודות בשורה, והשאר בתפריט */}
                <div className={styles.userSection}>
                    <span className={styles.greeting}>
                        שלום, <b className={styles.username}>{user?.full_name || user?.username}</b>
                    </span>

                    {user?.role === 'player' && (
                        <span className={styles.pointsBadge}>
                            <Icon name="stars" className={styles.pointsIcon} /><span className={styles.pointsLabel}>הנקודות שלי: </span>{user.points || 0}
                        </span>
                    )}
                </div>

                <div className={styles.quickActions}>
                    {/* השתקה/הפעלה מהירה של הצלילים: רק בזמן משחק, וגלויה גם במובייל */}
                    {isInGame && <SoundToggle />}
                    <button type="button" className={styles.burger} onClick={() => setMenuOpen(o => !o)}
                        aria-expanded={menuOpen} aria-controls="nav-menu" aria-label={menuOpen ? 'סגירת התפריט' : 'פתיחת התפריט'}>
                        <span className={`${styles.burgerLines} ${menuOpen ? styles.burgerOpen : ''}`} aria-hidden="true" />
                    </button>
                </div>

                <div id="nav-menu" className={`${styles.menu} ${menuOpen ? styles.menuOpen : ''}`}>
                    <button type="button" onClick={() => { setMenuOpen(false); setProfileOpen(true); }} className={styles.navButton}>
                        <Icon name="diamond" size="xs" /> האזור שלי
                    </button>
                    <button type="button" onClick={() => go('/info')} className={styles.navButton}>
                        <Icon name="book" /> מדריך החוקר
                    </button>
                    {isDeveloper && isOutsideStudio && (
                        <button type="button" onClick={() => go('/developer')} className={`${styles.navButton} ${styles.studioButton}`}>
                            <Icon name="castle" /> חזרה לסטודיו
                        </button>
                    )}
                    {!isDeveloper && !pathname.startsWith('/lobby') && (
                        <button type="button" onClick={() => go('/lobby')} className={styles.navButton}>
                            <Icon name="castle" /> חזרה ללובי
                        </button>
                    )}
                    <button type="button" onClick={handleLogout} className={`${styles.navButton} ${styles.logoutButton}`}>
                        התנתקות
                    </button>
                </div>
            </div>

            {/* רקע כהה מאחורי התפריט הפתוח במובייל: לחיצה עליו סוגרת */}
            {menuOpen && <div className={styles.scrim} onClick={() => setMenuOpen(false)} aria-hidden="true" />}
            {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}
        </nav>
    );
};

export default Navbar;
