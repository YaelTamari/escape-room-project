import React from 'react';
import styles from './RoomCard.module.css';
import { assetUrl } from '../../config';

const RoomCard = ({ room, onManage, onEdit, onDelete }) => {
    return (
        <div className={styles.card}>

            {room.cover_image_url && (
                <div className={styles.imageWrapper}>
                    <img 
                        src={assetUrl(room.cover_image_url)} 
                        alt={room.title} 
                        className={styles.cardImage} 
                    />
                </div>
            )}

            <h3 className={styles.title}>{room.title}</h3>
            
            <p className={styles.timer}>
                ⏱️ זמן: {Math.floor(room.timer_seconds / 60)} דקות
            </p>

            <div className={styles.buttonGroup}>
                <button 
                    onClick={() => onManage(room.id)} 
                    className={`${styles.button} ${styles.manageBtn}`}
                >
                    🧩 ניהול חידות
                </button>
                
                <button 
                    onClick={() => onEdit(room.id)} 
                    className={`${styles.button} ${styles.editBtn}`}
                >
                    ✏️ עריכה
                </button>
                
                <button 
                    onClick={() => onDelete(room.id)} 
                    className={`${styles.button} ${styles.deleteBtn}`}
                >
                    🗑️ מחיקה
                </button>
            </div>
        </div>
    );
};

export default RoomCard;