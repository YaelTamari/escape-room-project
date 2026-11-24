import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import SoundToggle from '../SoundToggle/SoundToggle';
import styles from './Navbar.module.css';

const Navbar = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const isDeveloper = user?.role === 'developer';
    // מנהל/ת שנכנס/ה ללובי או למשחק כדי לבדוק חדרים מקבל/ת דרך מהירה חזרה
    const isOutsideStudio = !pathname.startsWith('/developer') && !pathname.startsWith('/manage-room');
    const isInGame = pathname.startsWith('/play/');

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <nav className={styles.navbar}>
            <div className={styles.logoContainer}>
                <h2 className={styles.logo}>
                    {isDeveloper ? ' סטודיו מפתחים' : 'EscapeMaster'}
                </h2>
            </div>

            <div className={styles.userSection}>
                <span className={styles.greeting}>
                    שלום, <b className={styles.username}>{user?.username}</b>
                </span>

                {user?.role === 'player' && (
                    <span className={styles.pointsBadge}>
                        הנקודות שלי: {user.points || 0} 🔮
                    </span>
                )}

                <div className={styles.logoutWrapper}>
                    {/* השתקה/הפעלה מהירה של הצלילים: רק בזמן משחק */}
                    {isInGame && <SoundToggle />}
                    {isDeveloper && isOutsideStudio && (
                        <button onClick={() => navigate('/developer')} className={`${styles.navButton} ${styles.studioButton}`}>
                            🏰 חזרה לסטודיו
                        </button>
                    )}
                    <button onClick={handleLogout} className={`${styles.navButton} ${styles.logoutButton}`}>
                        התנתקות 🗝️
                    </button>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
