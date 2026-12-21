import React from 'react';
import GemStone from '../GemStone/GemStone';
import styles from './RoomCard.module.css';
import { assetUrl } from '../../config';
import Icon from '../Icon/Icon';

/**
 * כרטיס חדר בדשבורד המפתחים ("היצירות שלי").
 * אותה שפה עיצובית כמו בלובי: מסגרת זהב כפולה, אבן חן מלוטשת, גובה אחיד וזוהר זהב בריחוף.
 * הכפתורים (ניהול חידות / עריכה / מחיקה) נשארו כמו שהיו.
 */
const RoomCard = ({ room, onManage, onEdit, onDelete }) => {
    // שעון חול (אייקון שעון) או ללא הגבלת זמן (אייקון נר)
    const timerText = room.timer_enabled
        ? <><Icon name="hourglass" size="xs" /> שעון חול · {Math.round(room.timer_seconds / 60)} דק׳ לשלב</>
        : <><Icon name="candle" size="xs" /> ללא הגבלת זמן</>;

    return (
        <article className={styles.card}>
            <GemStone tone="sapphire" className={styles.gem} />

            <div className={styles.inner}>
                <header className={styles.titleBand}>
                    <h3 className={styles.title}>{room.title}</h3>
                </header>

                <div className={styles.imageWrapper}>
                    {room.cover_image_url ? (
                        <img
                            src={assetUrl(room.cover_image_url)}
                            alt={room.title}
                            className={styles.cardImage}
                        />
                    ) : (
                        <div className={styles.noImage}>אין תמונה לחדר</div>
                    )}
                </div>

                <div className={styles.divider} aria-hidden="true" />

                <p className={styles.timer}>
                    <span>רמה {room.difficulty_level || 1}</span>
                    <span className={styles.sep} aria-hidden="true">|</span>
                    <span>{timerText}</span>
                </p>
                {room.min_points_required > 0 && (
                    <p className={styles.required}>דרושות {room.min_points_required} נקודות לכניסה</p>
                )}

                {/* הכפתורים תמיד בתחתית, כך שכל הכרטיסים מיושרים */}
                <div className={styles.spacer} aria-hidden="true" />

                <div className={styles.buttonGroup}>
                    <button type="button" onClick={() => onManage(room.id)} className={`${styles.button} ${styles.manageBtn}`}>
                        <Icon name="hint" size="xs" /> ניהול חידות
                    </button>
                    <button type="button" onClick={() => onEdit(room.id)} className={`${styles.button} ${styles.editBtn}`}>
                        <Icon name="book" size="xs" /> עריכה
                    </button>
                    <button type="button" onClick={() => onDelete(room.id)} className={`${styles.button} ${styles.deleteBtn}`}>
                        <Icon name="trash" size="xs" /> מחיקה
                    </button>
                </div>
            </div>
        </article>
    );
};

export default RoomCard;
