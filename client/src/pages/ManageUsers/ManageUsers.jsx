import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllUsers, updateUserRole } from '../../api/userApi';
import Navbar from '../../components/Navbar/Navbar';
import Modal from '../../components/Modal/Modal';
import styles from './ManageUsers.module.css';
import Icon from '../../components/Icon/Icon';

const ROLE_DEVELOPER = 'developer';
const ROLE_PLAYER = 'player';
const GLOW_DURATION_MS = 2200;

// מנהלים ראשונים, אחר כך לפי שם (כמו בשרת, כדי שהסדר יישמר אחרי שינוי)
const sortUsers = (list) => [...list].sort((a, b) => {
    if (a.role !== b.role) return a.role === ROLE_DEVELOPER ? -1 : 1;
    return a.username.localeCompare(b.username, 'he');
});

const ManageUsers = () => {
    const navigate = useNavigate();

    const [users, setUsers] = useState([]);
    const [currentUserId, setCurrentUserId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [search, setSearch] = useState('');

    const [pendingChange, setPendingChange] = useState(null); // { user, newRole }
    const [isSaving, setIsSaving] = useState(false);
    const [resultModal, setResultModal] = useState(null);     // { title, message, type, glowUserId? }
    const [glowingUserId, setGlowingUserId] = useState(null);

    useEffect(() => {
        const loadUsers = async () => {
            try {
                const res = await getAllUsers();
                setUsers(sortUsers(res.users || []));
                setCurrentUserId(res.currentUserId);
            } catch (err) {
                setLoadError(err?.message || 'לא הצלחנו לטעון את רשימת המשתמשים');
            } finally {
                setLoading(false);
            }
        };
        loadUsers();
    }, []);

    // מכבה את אנימציית הזוהר אחרי שהסתיימה
    useEffect(() => {
        if (!glowingUserId) return undefined;
        const timer = setTimeout(() => setGlowingUserId(null), GLOW_DURATION_MS);
        return () => clearTimeout(timer);
    }, [glowingUserId]);

    const developerCount = users.filter(u => u.role === ROLE_DEVELOPER).length;
    const playerCount = users.length - developerCount;

    const filteredUsers = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return users;
        return users.filter(u => u.username.toLowerCase().includes(term));
    }, [users, search]);

    // למה אי אפשר לשנות את המשתמש הזה (או null אם אפשר)
    const getLockReason = (user) => {
        if (user.id === currentUserId) return 'אי אפשר לשנות את ההרשאה של עצמך';
        if (user.role === ROLE_DEVELOPER && developerCount <= 1) return 'חייב/ת להישאר לפחות מנהל/ת אחד/ת';
        return null;
    };

    const requestChange = (user) => {
        const newRole = user.role === ROLE_DEVELOPER ? ROLE_PLAYER : ROLE_DEVELOPER;
        setPendingChange({ user, newRole });
    };

    const confirmChange = async () => {
        if (!pendingChange || isSaving) return;
        const { user, newRole } = pendingChange;
        setIsSaving(true);

        try {
            const res = await updateUserRole(user.id, newRole);
            setUsers(prev => sortUsers(prev.map(u => (u.id === user.id ? { ...u, role: newRole } : u))));
            setResultModal({
                glowUserId: user.id, // הזוהר יופעל אחרי סגירת החלונית, כדי שיראו אותו

                title: newRole === ROLE_DEVELOPER ? 'מפתח המנהלים הוענק' : 'ההרשאה עודכנה',
                message: res.requiresRelogin
                    ? `${res.message}. כדי שהשינוי ייכנס לתוקף באתר, ${user.username} צריך/ה להתנתק ולהתחבר מחדש.`
                    : res.message,
                type: 'success'
            });
        } catch (err) {
            setResultModal({
                title: 'לא ניתן לעדכן',
                message: err?.message || 'אירעה שגיאה בעדכון ההרשאה',
                type: 'danger'
            });
        } finally {
            setIsSaving(false);
            setPendingChange(null);
        }
    };

    if (loading) return <div className={styles.loading}><Icon name="book" /> פותח את ספר המשתמשים...</div>;

    return (
        <div className={styles.pageContainer}>
            <Navbar />

            <div className={styles.mainContent}>
                <div className={styles.headerCard}>
                    <div>
                        <h1 className={styles.headerTitle}>ניהול משתמשים</h1>
                        <p className={styles.headerSubtitle}>
                            כאן אפשר להעניק מפתח מנהלים לשחקנים, או להחזיר מנהלים למשחק.
                        </p>
                    </div>
                    <button type="button" onClick={() => navigate('/developer')} className={styles.backButton}>
                        חזרה לסטודיו ←
                    </button>
                </div>

                <div className={styles.toolbar}>
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="חיפוש לפי שם משתמש..."
                        className={styles.searchInput}
                        aria-label="חיפוש משתמש"
                    />
                    <div className={styles.counters}>
                        <span className={`${styles.counter} ${styles.counterDeveloper}`}><Icon name="wand" size="xs" /> {developerCount} מנהלים</span>
                        <span className={`${styles.counter} ${styles.counterPlayer}`}><Icon name="castle" size="xs" /> {playerCount} שחקנים</span>
                    </div>
                </div>

                {loadError && <p className={styles.errorMessage}>{loadError}</p>}

                {!loadError && filteredUsers.length === 0 && (
                    <div className={styles.emptyState}>לא נמצאו משתמשים התואמים לחיפוש</div>
                )}

                <ul className={styles.usersGrid}>
                    {filteredUsers.map(user => {
                        const isDeveloper = user.role === ROLE_DEVELOPER;
                        const isMe = user.id === currentUserId;
                        const lockReason = getLockReason(user);

                        return (
                            <li
                                key={user.id}
                                className={[
                                    styles.userCard,
                                    isDeveloper ? styles.cardDeveloper : styles.cardPlayer,
                                    glowingUserId === user.id ? styles.cardGlow : ''
                                ].join(' ')}
                            >
                                <div className={styles.avatar} aria-hidden="true">
                                    {user.username.charAt(0)}
                                </div>

                                <div className={styles.userInfo}>
                                    <h3 className={styles.username}>
                                        {user.username}
                                        {isMe && <span className={styles.meTag}>(את/ה)</span>}
                                    </h3>
                                    <span className={`${styles.roleBadge} ${isDeveloper ? styles.badgeDeveloper : styles.badgePlayer}`}>
                                        {isDeveloper ? <><Icon name="wand" size="xs" /> מנהל/ת</> : <><Icon name="castle" size="xs" /> שחקן/ית</>}
                                    </span>
                                    <span className={styles.points}><Icon name="stars" size="xs" /> {user.points ?? 0} נקודות</span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => requestChange(user)}
                                    disabled={Boolean(lockReason)}
                                    title={lockReason || ''}
                                    className={`${styles.actionButton} ${isDeveloper ? styles.actionDemote : styles.actionPromote}`}
                                >
                                    {isDeveloper ? 'החזר לשחקן/ית' : 'הענק מפתח מנהלים'}
                                </button>

                                {lockReason && <p className={styles.lockReason}>{lockReason}</p>}
                            </li>
                        );
                    })}
                </ul>
            </div>

            {pendingChange && (
                <Modal
                    title={pendingChange.newRole === ROLE_DEVELOPER ? 'הענקת מפתח מנהלים' : 'החזרה לשחקן/ית'}
                    message={pendingChange.newRole === ROLE_DEVELOPER
                        ? `להעניק ל-${pendingChange.user.username} את מפתח המנהלים? הוא/היא יוכל/תוכל ליצור ולנהל חדרים ולנהל משתמשים.`
                        : `להחזיר את ${pendingChange.user.username} להיות שחקן/ית? הגישה לסטודיו תיחסם מיד.`}
                    confirmText={isSaving ? 'מעדכן...' : 'כן, עדכן'}
                    confirmType={pendingChange.newRole === ROLE_DEVELOPER ? 'success' : 'danger'}
                    onConfirm={confirmChange}
                    showCancel
                    cancelText="ביטול"
                    onCancel={() => setPendingChange(null)}
                />
            )}

            {resultModal && (
                <Modal
                    title={resultModal.title}
                    message={resultModal.message}
                    confirmText="הבנתי"
                    confirmType={resultModal.type}
                    onConfirm={() => {
                        if (resultModal.glowUserId) setGlowingUserId(resultModal.glowUserId);
                        setResultModal(null);
                    }}
                />
            )}
        </div>
    );
};

export default ManageUsers;
