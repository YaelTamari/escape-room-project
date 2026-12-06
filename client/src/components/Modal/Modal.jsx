import React from 'react';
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

   return (
        <div className={styles.overlay}>
            {/* אם זו מגילה, נוסיף מחלקה מיוחדת שמבטלת את הרקע והמסגרת לחלוטין */}
            <div className={`${styles.modalBox} ${isScroll ? styles.scrollBox : ''}`}>

                {/* מציגים את הכותרת הכללית רק אם זו לא מגילה */}
                {!isScroll && title && (
                    <h3 className={styles.title}>
                        {title}
                    </h3>
                )}

                <div className={styles.message}>{message}</div>

                <div className={styles.buttonGroup}>
                    <button onClick={onConfirm} className={`${styles.btn} ${confirmClass}`}>
                        {isScroll ? <>סגור מגילה <Icon name="scroll" size="xs" /></> : confirmText}
                    </button>

                    {extraActions.map(action => (
                        <button key={action.text} onClick={action.onClick} className={`${styles.btn} ${classFor(action.type)}`}>
                            {action.text}
                        </button>
                    ))}

                    {/* כפתור ביטול - יוצג אך ורק אם showCancel הוא true */}
                    {showCancel && (
                        <button onClick={onCancel} className={`${styles.btn} ${styles.cancelBtn}`}>
                            {cancelText}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Modal;