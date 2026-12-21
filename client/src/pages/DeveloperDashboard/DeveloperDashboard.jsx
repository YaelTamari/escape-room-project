import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyRooms, deleteRoom } from '../../api/roomApi'; 

import Navbar from '../../components/Navbar/Navbar';
import RoomCard from '../../components/RoomCard/RoomCard';
import Modal from '../../components/Modal/Modal'; 
import { useFetch } from '../../hooks/useFetch'; 
import styles from './DeveloperDashboard.module.css'; 
import Icon from '../../components/Icon/Icon';

const DeveloperDashboard = () => {
    const navigate = useNavigate();
    const token = localStorage.getItem('token');
    const { data, loading, error } = useFetch(getMyRooms, token);
    const [myRooms, setMyRooms] = useState([]);
    const [roomToDelete, setRoomToDelete] = useState(null); 
    const [successMessage, setSuccessMessage] = useState('');
    const [deleteError, setDeleteError] = useState('');
    useEffect(() => {
        if (data && data.rooms) {
            setMyRooms(data.rooms);
        }
    }, [data]);

    useEffect(() => {
        if (!token) navigate('/login');
    }, [token, navigate]);

    const handleCreateNewRoom = () => navigate('/developer/create-room');
    const handleEditRoom = (roomId) => navigate(`/developer/edit-room/${roomId}`);
    const handleManageQuestions = (roomId) => navigate(`/manage-room/${roomId}`);
    const handleDeleteClick = (roomId) => {
        setRoomToDelete(roomId); 
    };

    //  מופעלת רק אם המשתמש לחץ "כן, מחק!" בתוך המודאל
    const executeDelete = async () => {
        try {
            await deleteRoom(roomToDelete, token);
            setMyRooms(myRooms.filter(room => room.id !== roomToDelete));
            setRoomToDelete(null); // מכבה את מודאל האזהרה
            setSuccessMessage('האתגר נמחק בהצלחה!'); // מדליק את מודאל ההצלחה
        } catch {
            setRoomToDelete(null);
            setDeleteError('לא הצלחנו למחוק את האתגר. נסו שוב בעוד רגע.');
        }
    };

    if (loading) return <div className={styles.loading}><Icon name="hourglass" /> טוען את נתוני הדאשבורד...</div>;

    return (
        <div className={styles.dashboardContainer}>
            <Navbar />

            <div className={styles.mainContent}>
                <div className={styles.headerCard}>
                    <div>
                        <h1 className={styles.headerTitle}>ניהול האתגרים שלי</h1>
                        <p className={styles.headerSubtitle}>כאן תוכל ליצור ולנהל את ההרפתקאות שהשחקנים יחוו.</p>
                    </div>

                    <div className={styles.headerActions}>
                        <button
                            type="button"
                            onClick={handleCreateNewRoom}
                            className={styles.createButton}
                        >
                            <Icon name="sparkles" /> צור אתגר חדש
                        </button>
                        <div className={styles.secondaryActions}>
                            <button
                                type="button"
                                onClick={() => navigate('/developer/users')}
                                className={styles.secondaryButton}
                            >
                                <Icon name="book" /> ניהול משתמשים
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/lobby')}
                                className={styles.secondaryButton}
                                title="כניסה לכל החדרים כמו שחקן, בלי נעילת נקודות"
                            >
                                <Icon name="castle" /> לובי השחקנים
                            </button>
                        </div>
                    </div>
                </div>

                {error && <p className={styles.errorMessage}>{error}</p>}

                <h2 className={styles.sectionTitle}>היצירות שלי</h2>

                {myRooms.length === 0 ? (
                    <div className={styles.emptyState}>
                        עדיין לא יצרת אתגרים. לחץ על ״צור אתגר חדש״ כדי להתחיל את הקסם! <Icon name="sparkles" />
                    </div>
                ) : (
                    <div className={styles.roomsGrid}>
                        {myRooms.map(room => (
                            <RoomCard 
                                key={room.id} 
                                room={room} 
                                onManage={handleManageQuestions} 
                                onEdit={handleEditRoom} 
                                onDelete={handleDeleteClick} 
                            />
                        ))}
                    </div>
                )}
            </div>

            
            {roomToDelete && (
                <Modal 
                    title="מחיקת חדר"
                    message="האם אתה בטוח שברצונך למחוק אתגר זה לצמיתות? הפעולה הזו תמחק גם את כל החידות שבתוכו."
                    confirmText="כן, מחק הכל"
                    confirmType="danger"
                    onConfirm={executeDelete} 
                    showCancel
                    cancelText="ביטול"
                    onCancel={() => setRoomToDelete(null)} 
                />
            )}

            {deleteError && (
                <Modal
                    title="שגיאה"
                    message={deleteError}
                    confirmText="הבנתי"
                    confirmType="danger"
                    onConfirm={() => setDeleteError('')}
                />
            )}

            {successMessage && (
                <Modal 
                    title="פעולה הושלמה"
                    titleColor="#dfb76c"
                    message={successMessage}
                    confirmText="המשך"
                    confirmType="success"
                    onConfirm={() => setSuccessMessage('')} 
                />
            )}

        </div>
    );
};

export default DeveloperDashboard;