import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getRoomElements, deleteRoomElement } from '../../api/roomElementApi';
import ElementEditor from '../ElementEditor/ElementEditor';
import Modal from '../Modal/Modal';
import { TYPE_ICON_NAMES } from '../Toolbox/toolIcons';
import LockGlyph from '../CodeLock/LockGlyph';
import { SYMBOL_SET_LABELS, VARIANT_LABELS, codeDirection, symbolLabel } from '../../utils/lockSymbols';
import styles from './RoomElementsManager.module.css';
import Icon from '../Icon/Icon';

const parseJson = (value) => {
    if (!value) return null;
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return null; }
};



// תקציר מפה: כמה תחנות, וכמה מהן זזות / נעולות
const mapSummary = (config) => {
    const stations = config?.stations || [];
    const count = (mode) => stations.filter(st => st.mode === mode).length;
    const parts = [[count('movable'), 'זזות'], [count('locked'), 'נעולות'], [count('audio'), 'שמע']]
        .filter(([n]) => n).map(([n, word]) => ` · ${n} ${word}`).join('');
    return `מפה · ${stations.length} תחנות${parts}`;
};

// שורה ברשימה: לכל סוג תקציר משלו. במנעול המפתחת רואה גם את הקוד שקבעה.
// stageLabel: באיזה שלב האלמנט מופיע ("כל השלבים" או "שלב 3")
const ElementRow = ({ element, stageLabel, onEdit, onDelete }) => {
    const config = parseJson(element.config);
    const secret = parseJson(element.secret_content);
    const isLock = element.element_type === 'lock';

    return (
        <li className={styles.item}>
            <span className={styles.icon} aria-hidden="true">
                <Icon name={TYPE_ICON_NAMES[element.element_type] || 'painting'} size="md" />
            </span>
            <span className={styles.info}>
                <strong className={styles.name}>{element.button_label}</strong>
                {isLock && config && (
                    <span className={styles.meta}>
                        {VARIANT_LABELS[config.variant]} · {SYMBOL_SET_LABELS[config.symbolSet]}
                        {secret?.code && (
                            <span className={styles.code} dir={codeDirection(config.symbolSet)} aria-label={`הקוד: ${secret.code.map(symbolLabel).join(' ')}`}>
                                {secret.code.map((symbol, i) => <LockGlyph key={i} symbol={symbol} className={styles.codeGlyph} />)}
                            </span>
                        )}
                    </span>
                )}
                {element.element_type === 'scroll' && <span className={styles.meta}>מגילה</span>}
                {element.element_type === 'map' && <span className={styles.meta}>{mapSummary(config)}</span>}
                {element.element_type === 'audio' && <span className={styles.meta}>תיבת נגינה</span>}
                {element.element_type === 'flashlight' && (
                    <span className={styles.meta}>
                        {config?.light === 'warm' ? 'פנס חם' : 'אור UV'} · {(config?.clues || []).length + (config?.props || []).filter(p => p.role !== 'decor').length} דברים לגלות · {(config?.props || []).length} חפצים
                    </span>
                )}
                {element.element_type === 'image' && <span className={styles.meta}>{element.asset_name || 'תמונה'}</span>}
                <span className={`${styles.stageTag} ${element.question_id ? styles.stageTagOne : ''}`}>{stageLabel}</span>
            </span>
            <span className={styles.rowActions}>
                <button type="button" onClick={() => onEdit(element)} className={styles.editBtn} aria-label={`עריכת ${element.button_label}`}>
                    עריכה
                </button>
                <button type="button" onClick={() => onDelete(element)} className={styles.deleteBtn} aria-label={`מחיקת ${element.button_label}`}>
                    מחיקה
                </button>
            </span>
        </li>
    );
};

/**
 * ניהול האלמנטים של החדר (בעמוד ניהול השאלות): רשימה, עריכה, מחיקה, וכפתור שפותח את העורך.
 * questions: שלבי החדר (מהעמוד), לשיוך אלמנט לשלב מסוים
 */
export default function RoomElementsManager({ roomId, questions = [] }) {
    const [elements, setElements] = useState([]);
    const [loading, setLoading] = useState(true);
    // editor: null = סגור · { element: null } = אלמנט חדש · { element } = עריכה
    const [editor, setEditor] = useState(null);
    const [toDelete, setToDelete] = useState(null);
    const [notice, setNotice] = useState(null);   // { title, message, type } להודעות במודל

    const load = useCallback(async () => {
        try {
            const data = await getRoomElements(roomId);
            setElements(Array.isArray(data) ? data : []);
        } catch {
            setNotice({ title: 'שגיאה', message: 'לא הצלחנו לטעון את האלמנטים של החדר.', type: 'danger' });
        } finally {
            setLoading(false);
        }
    }, [roomId]);

    useEffect(() => { if (roomId) load(); }, [roomId, load]);

    // השלבים לפי הסדר, עם המספר שהמפתחת רואה ברשימת השלבים
    const stages = questions.map((q, i) => ({
        id: q.id,
        label: `שלב ${i + 1}${q.question_text ? ` · ${q.question_text.slice(0, 30)}` : ''}`
    }));
    const stageLabelOf = (element) => {
        if (!element.question_id) return 'בכל השלבים';
        const index = questions.findIndex(q => q.id === element.question_id);
        return index >= 0 ? `רק בשלב ${index + 1}` : 'שלב שנמחק';
    };

    const handleSaved = async (isEdit) => {
        setEditor(null);
        await load();
        setNotice({ title: 'נשמר ✦', message: isEdit ? 'השינויים באלמנט נשמרו.' : 'האלמנט נוסף לחדר.', type: 'success' });
    };

    const confirmDelete = async () => {
        const element = toDelete;
        setToDelete(null);
        try {
            await deleteRoomElement(element.id);
            setElements(prev => prev.filter(el => el.id !== element.id));
        } catch {
            setNotice({ title: 'שגיאה', message: 'המחיקה נכשלה. נסו שוב.', type: 'danger' });
        }
    };

    if (loading) return <div className={styles.loading}><Icon name="hourglass" /> טוען אלמנטים...</div>;

    return (
        <section className={styles.card} aria-labelledby="elements-manager-title">
            <h3 id="elements-manager-title" className={styles.title}>אביזרים ומנעולים בחדר</h3>

            {elements.length === 0 ? (
                <p className={styles.empty}>עוד אין אביזרים בחדר. אפשר להוסיף מגילה, תמונה, מנעול קודן או מפה אינטראקטיבית.</p>
            ) : (
                <ul className={styles.list}>
                    {elements.map(el => (
                        <ElementRow key={el.id} element={el} stageLabel={stageLabelOf(el)}
                            onEdit={(element) => setEditor({ element })} onDelete={setToDelete} />
                    ))}
                </ul>
            )}

            <button type="button" className={styles.addBtn} onClick={() => setEditor({ element: null })}>
                ＋ אלמנט חדש
            </button>

            {/* החלונות נפתחים דרך Portal ישירות ב-body: העמודה שבה הרכיב יושב משתמשת ב-backdrop-filter,
                וזה גורם ל-position: fixed להיות יחסי לעמודה ולא למסך */}
            {editor && createPortal(
                <ElementEditor
                    key={editor.element?.id || 'new'}
                    roomId={roomId}
                    element={editor.element}
                    stages={stages}
                    onSaved={handleSaved}
                    onClose={() => setEditor(null)}
                />,
                document.body
            )}

            {toDelete && createPortal(
                <Modal
                    title="מחיקת אלמנט"
                    message={`למחוק את "${toDelete.button_label}" מהחדר? שחקנים שכבר פתחו אותו יאבדו את הגישה.`}
                    confirmText="מחיקה"
                    confirmType="danger"
                    showCancel
                    cancelText="ביטול"
                    onConfirm={confirmDelete}
                    onCancel={() => setToDelete(null)}
                />,
                document.body
            )}

            {notice && createPortal(
                <Modal
                    title={notice.title}
                    message={notice.message}
                    confirmType={notice.type === 'danger' ? 'danger' : 'success'}
                    onConfirm={() => setNotice(null)}
                />,
                document.body
            )}
        </section>
    );
}
