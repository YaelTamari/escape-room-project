import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../../context/auth';
import { getAllRooms } from '../../api/roomApi';
import { getGameProgress, getLeaderboard } from '../../api/gameApi';

import Navbar from '../../components/Navbar/Navbar';
import LobbyRoomCard from '../../components/LobbyRoomCard/LobbyRoomCard';
import LeaderboardModal from '../../components/Leaderboard/LeaderboardModal';
import CertificateModal from '../../components/Certificate/CertificateModal';
import { starsFor } from '../../utils/stars';
import audioEngine from '../../services/audioEngine';
import { assetUrl } from '../../config';
import styles from './Lobby.module.css'; // ייבוא ה-CSS המופרד
import Icon from '../../components/Icon/Icon';
import InstallApp from '../../components/InstallApp/InstallApp';

const DEFAULT_ROOM_IMAGE = 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=600&auto=format&fit=crop';

const Lobby = () => {
    const { user, updatePoints } = useContext(AuthContext);
    const navigate = useNavigate();
    const token = localStorage.getItem('token');
    const playerPoints = user?.points || 0;
    // מנהלים נכנסים לכל החדרים לבדיקה, בלי נעילת נקודות
    const isDeveloper = user?.role === 'developer';

    const [rooms, setRooms] = useState([]);
    const [progressById, setProgressById] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [leaderboard, setLeaderboard] = useState(null);   // שלב 11: היכל התהילה
    const [showLeaderboard, setShowLeaderboard] = useState(false);
    const [showCertificate, setShowCertificate] = useState(false);

    useEffect(() => {
        if (!token) navigate('/login');
    }, [token, navigate]);

    // שלב 10: פרטי החדרים + ההתקדמות של השחקן (נעילות, שלבים, שיאים) מהשרת.
    // הלובי לא מחשב נעילות בעצמו: השרת הוא מקור האמת
    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        const load = async () => {
            try {
                const [roomsRes, progressRes, leadersRes] = await Promise.all([
                    getAllRooms(),
                    getGameProgress(),
                    getLeaderboard().catch(() => null)   // טבלת המובילים לא חוסמת את הלובי אם נכשלה
                ]);
                if (cancelled) return;
                setLeaderboard(leadersRes?.success ? leadersRes : null);
                setRooms(roomsRes?.rooms || []);
                const map = {};
                (progressRes?.rooms || []).forEach(p => { map[p.roomId] = p; });
                setProgressById(map);
                // מסנכרנים את הנקודות ב-Navbar עם הנקודות בשרת
                if (typeof progressRes?.points === 'number') {
                    const stored = JSON.parse(localStorage.getItem('user') || '{}').points || 0;
                    if (progressRes.points !== stored) updatePoints(progressRes.points - stored);
                }
            } catch (err) {
                if (!cancelled) setError(err?.message || 'לא הצלחנו לטעון את החדרים. נסו שוב בעוד רגע.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
        // updatePoints משתנה בכל רינדור של ה-Context, ואין צורך לטעון מחדש בגללו
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    const enterRoom = (roomId, stage) => {
        navigate(stage ? `/play/${roomId}?stage=${stage}` : `/play/${roomId}`);
    };

    // לחיצה על חדר נעול: המדליון רועד (בכרטיס) וצליל עמום. הלחיצה עצמה משחררת את השמע בדפדפן
    const handleLockedClick = () => {
        audioEngine.unlock();
        audioEngine.playSfx('wrong');
    };

    // חדר בלי שאלות: מוסתר משחקנים, ומוצג למנהלות עם תגית "בבנייה" (החלטה בשלב 10)
    const visibleRooms = rooms.filter(room => {
        const total = progressById[room.id]?.totalStages ?? 0;
        return total > 0 || isDeveloper;
    });

    // תעודת הניצחון: נבנית מהחדרים שהשחקן פיצח (מהשרת), ומוצגת רק אחרי חדר אחד לפחות
    const completedRooms = rooms
        .filter(room => progressById[room.id]?.roomCompleted)
        .map(room => {
            const p = progressById[room.id];
            return { id: room.id, title: room.title, stars: starsFor(p.bestTotal, p.maxTotal) };
        });
    const totalStars = completedRooms.reduce((sum, r) => sum + r.stars, 0);

    // "המשך מאיפה שעצרת": חדר שהתחילו ועוד לא סיימו (ולא נעול). אם יש כמה - זה שהכי קרוב לסיום.
    // לשרת אין חותמת "שוחק לאחרונה", ולכן אחוז ההתקדמות הוא הקריטריון.
    const resumeRoom = isDeveloper ? null : rooms
        .map(room => ({ room, p: progressById[room.id] }))
        .filter(({ p }) => p && p.completedStages > 0 && !p.roomCompleted && !p.locked)
        .sort((a, b) => b.p.completedStages / b.p.totalStages - a.p.completedStages / a.p.totalStages)[0] || null;

    if (loading) {
        return (
            <div className={styles.loading}>
                <Icon name="hourglass" /> טוען את נתוני החדרים מהשרת...
            </div>
        );
    }

    return (
        <div className={styles.lobbyContainer}>
            {/* רקע כחול-שחור עמוק עם נצנוצים עדינים (שכבות CSS בלבד, מאחורי הכרטיסים) */}
            <div className={styles.nightSky} aria-hidden="true">
                <span className={styles.stars} />
                <span className={styles.starsFar} />
            </div>

            {/* 3. סרגל הניווט הגנרי - העברנו לו Props של שחקן כדי שיציג את הניקוד */}
            <Navbar points={playerPoints} showProfile={true} />

            {/* אזור כותרת */}
            <div className={styles.headerSection}>
                <h1 className={styles.title}>בחר את האתגר הבא שלך</h1>
                <p className={styles.subtitle}>
                    פתור חידות מסובכות, אסוף יהלומים ופתח חדרים סודיים ברחבי המשחק.
                </p>
                {resumeRoom && (
                    <button type="button" className={styles.resumeButton}
                        onClick={() => enterRoom(resumeRoom.room.id, resumeRoom.p.currentStage)}>
                        <Icon name="hourglass" />
                        <span>המשך מאיפה שעצרת</span>
                        <span className={styles.resumeDetail}>{resumeRoom.room.title} · שלב {resumeRoom.p.currentStage}</span>
                    </button>
                )}

                {/* תעודת הצלחה רלוונטית לשחקנים בלבד. מנהלים מקבלים הסבר על מצב הבדיקה */}
                {isDeveloper ? (
                    <p className={styles.developerNotice}><Icon name="castle" /> מצב בדיקת מנהלים: כל החדרים פתוחים עבורך</p>
                ) : completedRooms.length > 0 && (
                    <button type="button" onClick={() => setShowCertificate(true)} className={styles.certificateButton} aria-haspopup="dialog">
                        <Icon name="scroll" /> הורד תעודת הצלחה
                    </button>
                )}

                {/* היכל התהילה נפתח כחלון קופץ במרכז המסך */}
                <button
                    type="button"
                    className={styles.hallLink}
                    onClick={() => setShowLeaderboard(true)}
                    disabled={!leaderboard}
                    aria-haspopup="dialog"
                >
                    <Icon name="trophy" /> היכל התהילה
                </button>

                {error && <p className={styles.errorMessage}>{error}</p>}

                {/* הצעה להתקין את המשחק למסך הבית (מוצגת רק כשאפשר, ועד שסוגרים אותה) */}
                <InstallApp />
            </div>

            {/* רשת החדרים */}
            <div className={styles.roomsGrid}>
                {visibleRooms.map((room) => (
                    <LobbyRoomCard
                        key={room.id}
                        room={room}
                        progress={progressById[room.id]}
                        imageUrl={room.cover_image_url ? assetUrl(room.cover_image_url) : DEFAULT_ROOM_IMAGE}
                        underConstruction={(progressById[room.id]?.totalStages ?? 0) === 0}
                        onEnter={enterRoom}
                        onLocked={handleLockedClick}
                    />
                ))}
            </div>

            {/* שלב 11: טבלת המובילים בחלון קופץ. מנהלות לא מופיעות בה */}
            {showLeaderboard && leaderboard && (
                <LeaderboardModal
                    onClose={() => setShowLeaderboard(false)}
                    leaders={leaderboard.leaders}
                    me={leaderboard.me}
                    meName={user?.username}
                    hiddenAsDeveloper={leaderboard.hiddenAsDeveloper}
                />
            )}

            {/* תעודת ניצחון להדפסה / שמירה כ-PDF */}
            {showCertificate && (
                <CertificateModal
                    name={user?.full_name || user?.username}
                    rooms={completedRooms}
                    totalStars={totalStars}
                    points={playerPoints}
                    onClose={() => setShowCertificate(false)}
                />
            )}
        </div>
    );
};

export default Lobby;
