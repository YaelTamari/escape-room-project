import React, { useEffect, useId, useRef } from 'react';
import styles from './Modal.module.css';
import Icon from '../Icon/Icon';

const Modal = ({
    title,
    message,
    onConfirm,
    onCancel,
    confirmText = "אישור",
    cancelText = "ביטול",
    confirmType = "primary", // primary, danger, success
    showCancel = false,
    // כפתורים נוספים (אופציונלי), בין כפתור האישור לכפתור הביטול: [{ text, type, onClick }]
    // type: 'primary' | 'danger' | 'success' | 'cancel'. קריאות קיימות בלי extraActions לא משתנות
    extraActions = [],
    // titleColor נשמר לתאימות עם קריאות קיימות. צבע הכותרת נקבע ב-Modal.module.css (זהב)
    // eslint-disable-next-line no-unused-vars
    titleColor
}) => {
    const isScroll = confirmType === 'scroll';
    const classFor = (type) => (type === 'danger' ? styles.dangerBtn
                       : type === 'success' ? styles.successBtn
                       : type === 'scroll' ? styles.scrollCloseBtn
                       : type === 'cancel' ? styles.cancelBtn
                       : styles.primaryBtn);
    const confirmClass = classFor(confirmType);
    const titleId = useId();
    const confirmRef = useRef(null);
    const cancelRef = useRef(null);

    // נגישות: כשהחלון נפתח, המיקוד עובר אליו (לכפתור "ביטול" כשיש, כדי שאנטר לא יאשר מחיקה בטעות).
    // רק בפתיחה: בחדר המשחק ההורה מתרנדר כל שנייה (השעון), ואסור "לחטוף" את המיקוד בכל פעם
    useEffect(() => {
        (cancelRef.current || confirmRef.current)?.focus();
    }, []);

    // Escape סוגר: מבטל כשיש ביטול, ואחרת כמו לחיצה על כפתור האישור (בחלונות מידע).
    // הפעולות נשמרות ב-ref, כדי שהמאזין יירשם פעם אחת ויקרא תמיד לגרסה העדכנית
    const keyActions = useRef({});
    keyActions.current = { onEscape: showCancel ? onCancel : onConfirm };
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') keyActions.current.onEscape?.(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

   return (
        <div className={styles.overlay}>
            {/* אם זו מגילה, נוסיף מחלקה מיוחדת שמבטלת את הרקע והמסגרת לחלוטין */}
            <div className={`${styles.modalBox} ${isScroll ? styles.scrollBox : ''}`}
                role="dialog" aria-modal="true" aria-labelledby={!isScroll && title ? titleId : undefined}>

                {/* מציגים את הכותרת הכללית רק אם זו לא מגילה */}
                {!isScroll && title && (
                    <h3 id={titleId} className={styles.title}>
                        {title}
                    </h3>
                )}

                <div className={styles.message}>{message}</div>

                <div className={styles.buttonGroup}>
                    <button ref={confirmRef} type="button" onClick={onConfirm} className={`${styles.btn} ${confirmClass}`}>
                        {isScroll ? <>סגור מגילה <Icon name="scroll" size="xs" /></> : confirmText}
                    </button>

                    {extraActions.map(action => (
                        <button key={action.text} type="button" onClick={action.onClick} className={`${styles.btn} ${classFor(action.type)}`}>
                            {action.text}
                        </button>
                    ))}

                    {/* כפתור ביטול - יוצג אך ורק אם showCancel הוא true */}
                    {showCancel && (
                        <button ref={cancelRef} type="button" onClick={onCancel} className={`${styles.btn} ${styles.cancelBtn}`}>
                            {cancelText}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Modal;