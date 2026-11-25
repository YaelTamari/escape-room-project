import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { createQuestion, getQuestionsByRoom, updateQuestion, deleteQuestion } from '../../api/questionApi';
import { getRoomById } from '../../api/roomApi';
import Navbar from '../../components/Navbar/Navbar';
import Modal from '../../components/Modal/Modal';
import { useFetch } from '../../hooks/useFetch';
import RoomElementsManager from '../../components/RoomElementsManager/RoomElementsManager';
import styles from './ManageRoomQuestions.module.css'; // ייבוא ה-CSS המופרד

const EMPTY_FORM = {
    story_text: '', question_text: '', question_type: 'text',
    correct_answer: '', hint_text: '', success_message: '',
    option_a: '', option_b: '', option_c: '', option_d: '',
    time_limit_minutes: ''
};

// מה שנשלח לשרת: הזמן בשניות (ריק = ברירת המחדל של החדר), וסדר השלב
const toPayload = (form, questionOrder) => {
    const { time_limit_minutes, ...rest } = form;
    const minutes = parseFloat(time_limit_minutes);
    return {
        ...rest,
        question_order: questionOrder,
        time_limit_seconds: minutes > 0 ? Math.round(minutes * 60) : null
    };
};

const ManageRoomQuestions = () => {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const { data, loading, error } = useFetch(getQuestionsByRoom, roomId);
    const [questions, setQuestions] = useState([]);
    const [selectedQuestionId, setSelectedQuestionId] = useState(null);
    const [formData, setFormData] = useState(EMPTY_FORM);
    const [isDirty, setIsDirty] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [questionToDelete, setQuestionToDelete] = useState(null);
    const [pendingSwitch, setPendingSwitch] = useState(null);
    const [showWarningModal, setShowWarningModal] = useState(false);
    // חלונית "שינויים שלא נשמרו": null, או מה רצו לעשות כשהיא קפצה ('finish' = סיום החדר, 'dashboard' = חזרה לדשבורד)
    const [unsavedIntent, setUnsavedIntent] = useState(null);
    const [errorMessage, setErrorMessage] = useState('');
    const [roomTimer, setRoomTimer] = useState({ enabled: false, defaultMinutes: 15 });

    useEffect(() => {
        if (data && data.questions) {
            setQuestions(data.questions);
        }
    }, [data]);

    // הגדרות שעון החול של החדר: קובעות אם להציג את שדה "זמן לשלב הזה"
    useEffect(() => {
        getRoomById(roomId)
            .then(res => {
                if (res?.room) {
                    setRoomTimer({
                        enabled: Boolean(res.room.timer_enabled),
                        defaultMinutes: Math.round((res.room.timer_seconds || 900) / 60)
                    });
                }
            })
            .catch(() => { /* בלי הגדרות טיימר השדה פשוט לא מוצג */ });
    }, [roomId]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData({ ...formData, [name]: value });
        setIsDirty(true);
    };

    const handleSelectQuestion = (q) => {
        if (isDirty) {
            setPendingSwitch(q);
            return;
        }
        executeSwitch(q);
    };

    const handleAddNewClick = () => {
        if (isDirty) {
            setPendingSwitch('NEW');
            return;
        }
        executeSwitch('NEW');
    };

    const executeSwitch = (target) => {
        if (target === 'NEW') {
            setSelectedQuestionId(null);
            setFormData(EMPTY_FORM);
        } else {
            setSelectedQuestionId(target.id);
            setFormData({
                story_text: target.story_text || '', question_text: target.question_text || '', question_type: target.question_type || 'text',
                correct_answer: target.correct_answer || '', hint_text: target.hint_text || '', success_message: target.success_message || '',
                option_a: target.option_a || '', option_b: target.option_b || '', option_c: target.option_c || '', option_d: target.option_d || '',
                time_limit_minutes: target.time_limit_seconds ? target.time_limit_seconds / 60 : ''
            });
        }
        setIsDirty(false);
        setPendingSwitch(null);
    };

    // שומר את השלב שבטופס. מחזיר true אם נשמר (משמש גם את "שמור וסיים" בחלונית)
    const saveQuestion = async () => {
        if (!formData.question_text.trim() || !formData.correct_answer.trim()) {
            setErrorMessage('כדי לשמור את השלב צריך למלא חידה ותשובה נכונה.');
            return false;
        }
        try {
            if (selectedQuestionId) {
                // שומרים על סדר השלב הקיים (קודם הוא לא נשלח, והשרת איפס אותו ל-1)
                const current = questions.find(q => q.id === selectedQuestionId);
                const payload = toPayload(formData, current?.question_order);
                const res = await updateQuestion(selectedQuestionId, payload);
                if (res && res.success) {
                    setIsDirty(false);
                    setQuestions(questions.map(q => q.id === selectedQuestionId ? { ...q, ...payload } : q));
                    return true;
                }
            } else {
                const newQuestionData = toPayload(formData, (questions?.length || 0) + 1);
                const res = await createQuestion(roomId, newQuestionData);
                if (res && res.success) {
                    setIsDirty(false);
                    setFormData(EMPTY_FORM);
                    const freshData = await getQuestionsByRoom(roomId);
                    if (freshData.success) setQuestions(freshData.questions);
                    return true;
                }
            }
            setErrorMessage('שגיאה בשמירת השאלה.');
        } catch {
            setErrorMessage('שגיאה בשמירת השאלה.');
        }
        return false;
    };

    const handleSubmitQuestion = async (e) => {
        e.preventDefault();
        const isNew = !selectedQuestionId;
        if (await saveQuestion()) {
            setSuccessMessage(isNew ? 'השלב החדש נוסף לחדר בהצלחה! 🚀' : 'השלב עודכן בהצלחה! ✨');
        }
    };

    const handleDeleteClick = (id, e) => {
        e.stopPropagation();
        setQuestionToDelete(id);
    };

    const executeDelete = async () => {
        try {
            await deleteQuestion(questionToDelete);
            setQuestions(questions.filter(q => q.id !== questionToDelete));

            if (selectedQuestionId === questionToDelete) {
                setSelectedQuestionId(null);
                setFormData(EMPTY_FORM);
                setIsDirty(false);
            }
            setQuestionToDelete(null);
            setSuccessMessage('השלב נמחק בהצלחה! 🗑️');
        } catch {
            setQuestionToDelete(null);
            setErrorMessage('שגיאה במחיקה.');
        }
    };

    // יש שינויים אמיתיים בטופס (לא סתם טופס ריק שנגעו בו)
    const hasUnsavedChanges = isDirty && Object.values(formData).some(value => String(value).trim() !== '' && value !== 'text');

    // ממשיך את הסיום אחרי שהטופס כבר שמור או שהשינויים נזנחו (questionCount: אחרי שמירה יש אולי שלב נוסף)
    const continueFinish = (questionCount = questions.length) => {
        if (questionCount < 5) {
            setShowWarningModal(true);
            return;
        }
        completeRoom();
    };

    const handleFinishClick = () => {
        if (hasUnsavedChanges) {
            setUnsavedIntent('finish');
            return;
        }
        continueFinish();
    };

    const handleBackToDashboard = () => {
        if (hasUnsavedChanges) {
            setUnsavedIntent('dashboard');
            return;
        }
        navigate('/developer');
    };

    // שלושת הכפתורים של החלונית
    const handleSaveAndContinue = async () => {
        const intent = unsavedIntent;
        const isNew = !selectedQuestionId;
        setUnsavedIntent(null);
        if (!(await saveQuestion())) return;      // השמירה נכשלה: נשארים בעריכה, והשגיאה מוצגת
        if (intent === 'dashboard') navigate('/developer');
        else continueFinish(questions.length + (isNew ? 1 : 0));
    };

    const handleLeaveWithoutSaving = () => {
        setUnsavedIntent(null);
        setIsDirty(false);
        navigate('/developer');
    };

    const completeRoom = () => {
        setSuccessMessage('החדר נשמר בהצלחה! ');
    };

    if (loading) return <div className={styles.loadingState}>טוען את נתוני החדר... ⏳</div>;
    if (error) return <div className={styles.errorState}>{error}</div>;

    return (
        <div className={styles.pageContainer}>
            <Navbar />

            {/* מיכל ראשי גמיש שמחלק את המסך ל-3 עמודות אינטראקטיביות */}
            <div className={styles.mainContent}>

                {/* עמודה 1: רשימת שאלות בצד */}
                <div className={styles.sidebar}>
                    <h3 className={styles.sidebarTitle}>
                        שלבי החדר ({questions.length})
                    </h3>
                    <div className={styles.questionsList}>
                        {questions.map((q, index) => {
                            const isSelected = selectedQuestionId === q.id;
                            return (
                                <div
                                    key={q.id}
                                    onClick={() => handleSelectQuestion(q)}
                                    className={`${styles.questionItem} ${isSelected ? styles.selectedQuestionItem : ''}`}
                                >
                                    <div>
                                        <strong className={isSelected ? styles.selectedStrongText : styles.strongText}>
                                            שלב {index + 1}
                                        </strong>
                                        <div className={styles.questionSnippet}>
                                            {q.question_text}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDeleteClick(q.id, e)}
                                        className={styles.deleteButton}
                                        title="מחק שלב"
                                    >
                                        🗑️
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <button type="button" onClick={handleAddNewClick} className={styles.createButton}>
                        ➕ יצירת שלב חדש
                    </button>
                </div>

                {/* עמודה 2: טופס עריכת השאלה והעלילה */}
                <div className={styles.formColumn}>
                    <div className={styles.formHeader}>
                        <h2 className={styles.formTitle}>
                            {selectedQuestionId ? '✏️ עריכת שלב קיים' : '✨ הוספת שלב חדש'}
                        </h2>
                        {isDirty && <span className={styles.dirtyWarning}>* קיימים שינויים שלא נשמרו</span>}
                    </div>

                    <form onSubmit={handleSubmitQuestion} className={styles.form}>
                        <label className={styles.label}>טקסט סיפור (העלילה שלפני החידה):</label>
                        <textarea name="story_text" value={formData.story_text} onChange={handleInputChange} rows="3" placeholder="למשל: הדלת נפתחה והגעתם לחדר חשוך..." className={styles.textareaField} />

                        <label className={styles.label}>חידה / שאלה (*חובה):</label>
                        <input type="text" name="question_text" value={formData.question_text} onChange={handleInputChange} required placeholder="למשל: מה הקוד למנעול?" className={styles.inputField} />

                        <label className={styles.label}>סוג החידה:</label>
                        <select name="question_type" value={formData.question_type} onChange={handleInputChange} className={styles.selectField}>
                            <option value="text">הזנת טקסט חופשי</option>
                            <option value="multiple_choice">שאלת אמריקאית (בחירה מרובה)</option>
                        </select>

                        {formData.question_type === 'multiple_choice' && (
                            <div className={styles.multipleChoiceContainer}>
                                <input type="text" name="option_a" value={formData.option_a} onChange={handleInputChange} placeholder="אפשרות א'" className={styles.multipleChoiceInput} />
                                <input type="text" name="option_b" value={formData.option_b} onChange={handleInputChange} placeholder="אפשרות ב'" className={styles.multipleChoiceInput} />
                                <input type="text" name="option_c" value={formData.option_c} onChange={handleInputChange} placeholder="אפשרות ג'" className={styles.multipleChoiceInput} />
                                <input type="text" name="option_d" value={formData.option_d} onChange={handleInputChange} placeholder="אפשרות ד'" className={styles.multipleChoiceInput} />
                            </div>
                        )}

                        <label className={styles.label}>תשובה נכונה (*חובה):</label>
                        <input type="text" name="correct_answer" value={formData.correct_answer} onChange={handleInputChange} required placeholder="התשובה" className={styles.inputField} />

                        <div className={styles.rowFields}>
                            <div className={styles.fieldWrapper}>
                                <label className={styles.fieldWrapperLabel}>רמז (אופציונלי):</label>
                                <input type="text" name="hint_text" value={formData.hint_text} onChange={handleInputChange} placeholder="רמז לשחקנים..." className={styles.inputField} />
                            </div>
                            <div className={styles.fieldWrapper}>
                                <label className={styles.fieldWrapperLabel}>הודעת הצלחה:</label>
                                <input type="text" name="success_message" value={formData.success_message} onChange={handleInputChange} placeholder="למשל: כל הכבוד!" className={styles.inputField} />
                            </div>
                        </div>

                        {/* זמן מיוחד לשלב: מוצג רק כשלחדר יש שעון חול */}
                        {roomTimer.enabled && (
                            <div className={styles.stageTimer}>
                                <label className={styles.label} htmlFor="time_limit_minutes">⏳ זמן לשלב הזה (בדקות, אופציונלי):</label>
                                <input
                                    id="time_limit_minutes"
                                    type="number"
                                    name="time_limit_minutes"
                                    min="0.5"
                                    max="120"
                                    step="0.5"
                                    value={formData.time_limit_minutes}
                                    onChange={handleInputChange}
                                    placeholder={`ברירת המחדל של החדר: ${roomTimer.defaultMinutes} דק׳`}
                                    className={styles.inputField}
                                />
                                <span className={styles.stageTimerHint}>
                                    השאירי ריק כדי להשתמש בזמן של החדר ({roomTimer.defaultMinutes} דקות).
                                </span>
                            </div>
                        )}

                        <button type="submit" disabled={!isDirty} className={styles.submitButton}>
                            {selectedQuestionId ? '💾 שמור עדכונים לשלב זה' : '➕ שמור שלב חדש'}
                        </button>
                    </form>
                </div>

                {/* עמודה 3: סיום חדר + פאנל ניהול האביזרים החדש והעצמאי */}
                <div className={styles.rightColumn}>
                    <div className={styles.roomElementsContainer}>
                        <RoomElementsManager roomId={roomId} questions={questions} />
                    </div>
                    {/* תיבת סיום החדר המקורית */}
                    <div className={styles.finishCard}>
                        <h3 className={styles.finishCardTitle}>סיום עריכה</h3>
                        <p className={styles.finishCardText}>לאחר שסיימת להזין את כל חידות החדר, לחץ כאן.</p>
                        <button type="button" onClick={handleFinishClick} className={styles.finishButton}>
                            סיום ושמירת החדר
                        </button>
                        <button type="button" onClick={handleBackToDashboard} className={styles.dashboardButton}>
                            חזרה לדשבורד
                        </button>
                    </div>

                </div>




            </div>

            {/* מודאלים נקיים */}
            {pendingSwitch && (
                <Modal title="⚠️ שינויים לא שמורים" titleColor="#d97706" message="האם לעזוב ללא שמירה?" confirmText="כן" confirmType="danger" onConfirm={() => executeSwitch(pendingSwitch)} showCancel cancelText="ביטול" onCancel={() => setPendingSwitch(null)} />
            )}
            {questionToDelete && (
                <Modal title="מחיקת שלב" message="בטוח שברצונך למחוק?" confirmText="כן, מחק!" confirmType="danger" onConfirm={executeDelete} showCancel cancelText="ביטול" onCancel={() => setQuestionToDelete(null)} />
            )}
            {/* שלוש אפשרויות: לשמור את השלב ולהמשיך, לצאת בלי לשמור, או לחזור לטופס */}
            {unsavedIntent && (
                <Modal
                    title="⚠️ יש שינויים שלא נשמרו"
                    message="בשלב שבטופס יש שינויים שעוד לא נשמרו. מה לעשות איתם?"
                    confirmText={unsavedIntent === 'dashboard' ? 'שמור וחזור לדשבורד' : 'שמור וסיים'}
                    confirmType="success"
                    onConfirm={handleSaveAndContinue}
                    extraActions={[{ text: 'צא בלי לשמור', type: 'danger', onClick: handleLeaveWithoutSaving }]}
                    showCancel
                    cancelText="חזור לעריכה"
                    onCancel={() => setUnsavedIntent(null)}
                />
            )}
            {showWarningModal && (
                <Modal title="מומלץ להוסיף חידות" titleColor="#3b82f6" message={`יצרת רק ${questions.length} שלבים. מומלץ לפחות 5.`} confirmText="סיום בכל זאת" confirmType="primary" onConfirm={() => { setShowWarningModal(false); completeRoom(); }} showCancel cancelText="חזור להוסיף" onCancel={() => setShowWarningModal(false)} />
            )}
            {errorMessage && (
                <Modal title="שגיאה" message={errorMessage} confirmText="הבנתי" confirmType="danger" onConfirm={() => setErrorMessage('')} />
            )}
            {successMessage && (
                <Modal title="פעולה הושלמה" titleColor="#10b981" message={successMessage} confirmText="המשך" confirmType="success" onConfirm={() => { setSuccessMessage(''); if (successMessage.includes('נשמר בהצלחה')) navigate('/developer'); }} />
            )}
        </div>
    );
};

export default ManageRoomQuestions;

