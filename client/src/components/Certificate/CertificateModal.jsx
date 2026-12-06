import React, { useEffect, useRef } from 'react';
import Icon from '../Icon/Icon';
import ShareAchievement from '../ShareAchievement/ShareAchievement';
import styles from './CertificateModal.module.css';

/**
 * תעודת ניצחון לשחקן: קלף עם מסגרת זהב כפולה, שם השחקן, החדרים שפוצחו, הכוכבים, הניקוד והתאריך.
 * "הדפס / שמור כ-PDF" קורא ל-window.print(). ב-@media print (בקובץ ה-CSS) מוסתר כל העמוד חוץ מהתעודה,
 * כך שהמדפסת (או "שמירה כ-PDF" בחלון ההדפסה) מקבלת דף אחד נקי בפורמט A4 לרוחב.
 *
 * name · rooms: [{ id, title, stars }] · totalStars · points · onClose
 */
const CertificateModal = ({ name, rooms, totalStars, points, onClose }) => {
    const closeRef = useRef(null);
    const previouslyFocused = useRef(null);
    const today = new Date().toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });

    // מיקוד בפתיחה והחזרה בסגירה, Esc סוגר, והעמוד שמאחור לא נגלל
    useEffect(() => {
        previouslyFocused.current = document.activeElement;
        closeRef.current?.focus({ preventScroll: true });
        const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', handleKey);
        document.body.classList.add(styles.bodyLocked);
        return () => {
            window.removeEventListener('keydown', handleKey);
            document.body.classList.remove(styles.bodyLocked);
            previouslyFocused.current?.focus?.({ preventScroll: true });
        };
    }, [onClose]);

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div role="dialog" aria-modal="true" aria-labelledby="certificate-title" className={styles.dialog}>
                <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="סגירת התעודה">×</button>

                {/* התעודה עצמה: זה החלק היחיד שמודפס */}
                <article className={styles.certificate}>
                    <div className={styles.frame}>
                        <Icon name="crown2" size="xl" className={styles.crown} />
                        <p className={styles.kicker}>ממלכת האתגרים · EscapeMaster</p>
                        <h2 id="certificate-title" className={styles.title}>תעודת ניצחון</h2>
                        <p className={styles.lead}>תעודה זו מוענקת בכבוד ובהוקרה ל</p>
                        <p className={styles.name}>{name}</p>
                        <p className={styles.lead}>
                            על תושייה, חשיבה חדה ואומץ לב בפיצוח {rooms.length === 1 ? 'חדר הבריחה' : `${rooms.length} חדרי בריחה`}:
                        </p>

                        <ul className={styles.rooms}>
                            {rooms.map(room => (
                                <li key={room.id} className={styles.room}>
                                    <span className={styles.roomTitle}>{room.title}</span>
                                    <span className={styles.roomStars} aria-label={`${room.stars} מתוך 3 כוכבים`}>
                                        {'★'.repeat(room.stars)}<span className={styles.starEmpty}>{'★'.repeat(3 - room.stars)}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>

                        <dl className={styles.stats}>
                            <div className={styles.stat}>
                                <dt>חדרים שפוצחו</dt>
                                <dd>{rooms.length}</dd>
                            </div>
                            <div className={styles.stat}>
                                <dt>כוכבים</dt>
                                <dd>{totalStars}</dd>
                            </div>
                            <div className={styles.stat}>
                                <dt>ניקוד</dt>
                                <dd>{points}</dd>
                            </div>
                        </dl>

                        <footer className={styles.footer}>
                            <span className={styles.date}>{today}</span>
                            <span className={styles.seal} aria-hidden="true">
                                <Icon name="trophy" size="lg" />
                            </span>
                            <span className={styles.signature}>שומרת השערים</span>
                        </footer>
                    </div>
                </article>

                <div className={styles.actions}>
                    <button type="button" className={styles.printButton} onClick={() => window.print()}>
                        <Icon name="scroll" /> הדפס / שמור כ-PDF
                    </button>
                    <button type="button" className={styles.backButton} onClick={onClose}>
                        <Icon name="castle" /> חזרה ללובי
                    </button>
                    <ShareAchievement className={styles.share}
                        message={`קיבלתי תעודת ניצחון ב-EscapeMaster: ${rooms.length === 1 ? 'חדר אחד פוצח' : `${rooms.length} חדרים פוצחו`}, ${totalStars} כוכבים ו-${points} נקודות! 🏆`} />
                </div>
            </div>
        </div>
    );
};

export default CertificateModal;
