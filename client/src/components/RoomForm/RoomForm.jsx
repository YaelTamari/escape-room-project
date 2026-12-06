import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAssets } from '../../api/assetApi';
import BackgroundPicker from '../BackgroundPicker/BackgroundPicker';
import HourglassDemo from '../Hourglass/HourglassDemo';
import Modal from '../Modal/Modal';
import styles from './RoomForm.module.css';
import Icon from '../Icon/Icon';


const RoomForm = ({ formData, handleChange, handleSubmit, loading, isEdit }) => {
    const navigate = useNavigate();
    const formRef = useRef(null);

    // שינויים שלא נשמרו (ליטוש 12): כל שינוי בטופס מסמן אותו, ו"ביטול וחזרה" שואל לפני שיוצאים
    const [dirty, setDirty] = useState(false);
    const [showLeave, setShowLeave] = useState(false);
    const trackChange = (e) => { setDirty(true); handleChange(e); };

    const handleBack = () => {
        if (dirty) { setShowLeave(true); return; }
        navigate('/developer');
    };

    // "שמור וצא": שולח את הטופס הרגיל (כולל בדיקות השדות של הדפדפן). אחרי השמירה העמוד מציג
    // את חלונית ההצלחה שלו, שמחזירה לדשבורד (בעריכה) או ממשיכה להוספת החידות (ביצירה)
    const handleSaveAndLeave = () => {
        setShowLeave(false);
        formRef.current?.requestSubmit();
    };

    // התמונות מנוהלות בתוך BackgroundPicker. כאן נשאר רק השמע
    const [audios, setAudios] = useState([]);
    const [audioPage, setAudioPage] = useState(1);
    const [hasMoreAudios, setHasMoreAudios] = useState(false);

    useEffect(() => {
        const fetchAudios = async () => {
            try {
                // רק מוזיקת רקע רגילה לחדר (בלי מנגינות האווירה של ההקלטות ובלי הקלטות)
                const audRes = await getAssets('audio', audioPage, 5, 'music');
                const audioList = audRes.assets || audRes.data?.assets || (Array.isArray(audRes.data) ? audRes.data : []);

                setAudios(prev => {
                    const combined = audioPage === 1 ? audioList : [...prev, ...audioList];
                    const uniqueAudios = Array.from(new Map(combined.map(item => [item.id, item])).values());
                    return uniqueAudios;
                });

                setHasMoreAudios(audRes.hasMore);
            } catch (error) {
                console.error("שגיאה בשמע:", error);
            }
        };
        fetchAudios();
    }, [audioPage]);


    return (
        <div className={styles.formContainer}>
            <div className={styles.headerContainer}>
                <h1 className={styles.title}>
                    {isEdit ? ' עריכת הגדרות חדר' : 'הגדרות החדר'}
                </h1>
                <button
                    type="button"
                    onClick={handleBack}
                    className={styles.cancelButton}
                >
                    ביטול וחזרה
                </button>
            </div>

            <form ref={formRef} onSubmit={(e) => { setDirty(false); handleSubmit(e); }} className={styles.formElement}>
                {/* סטודיו בשתי עמודות: מימין פרטים וסיפור, משמאל רקע, מוזיקה ושעון חול (במובייל אחת מתחת לשנייה) */}
                <div className={styles.studio}>
                    <section className={styles.studioPanel} aria-label="פרטי החדר והסיפור">
                        <h2 className={styles.panelTitle}><Icon name="scroll" /> פרטים וסיפור</h2>
                    <div>
                        <label className={styles.label}>שם האתגר (יופיע בלובי):</label>
                        <input
                            type="text"
                            name="title"
                            value={formData.title}
                            onChange={trackChange}
                            required
                            className={styles.input}
                            placeholder="לדוגמה: הפריצה למעבדת הסייבר..."
                        />
                    </div>

                    <div>
                        <label className={styles.label}>סיפור עלילתי (יופיע לשחקן בתחילת המשחק):</label>
                        <textarea
                            name="description"
                            value={formData.description}
                            onChange={trackChange}
                            required
                            className={`${styles.input} ${styles.textarea}`}
                            placeholder="מה סיפור המסגרת? מה מטרת השחקן?"
                        ></textarea>
                    </div>

                    <div className={styles.flexRow}>
                        <div className={styles.flexChildSmall}>
                            <label className={styles.label}>רמת קושי (1-5):</label>
                            <input type="number" name="difficulty_level" min="1" max="5" value={formData.difficulty_level} onChange={trackChange} required className={styles.input} />
                        </div>
                        <div className={styles.flexChildSmall}>
                            <label className={styles.label}>נקודות דרושות לכניסה:</label>
                            <input type="number" name="min_points_required" min="0" step="10" value={formData.min_points_required} onChange={trackChange} required className={styles.input} />
                        </div>
                    </div>
                    </section>

                    <section className={styles.studioPanel} aria-label="אווירה: רקע, מוזיקה ושעון חול">
                        <h2 className={styles.panelTitle}><Icon name="candle" /> אווירה ושעון חול</h2>
                    {/* 1. שער הרקעים: בחירה מגלריה או העלאת תמונה חדשה */}
                    <div>
                        <label className={styles.label}>תמונת רקע (ללובי ולמשחק עצמו):</label>
                        <BackgroundPicker
                            value={formData.bg_image_id}
                            onChange={(assetId) => trackChange({ target: { name: 'bg_image_id', value: assetId } })}
                            roomTitle={formData.title}
                        />
                    </div>

                    <hr className={styles.divider} />

                    <div className={styles.flexRow}>
                        {/* 2. בחירת מוזיקת רקע */}
                        <div className={styles.flexChild}>
                            <label className={styles.label}>מוזיקת רקע למשחק:</label>
                            <div className={styles.selectWithButton}>
                                <select
                                    name="bg_audio_id"
                                    value={formData.bg_audio_id || ''}
                                    onChange={trackChange}
                                    className={styles.input}
                                >
                                    <option value="">-- ללא מנגינה -- </option>
                                    {audios.map(aud => (
                                        <option key={aud.id} value={aud.id}>
                                            {aud.title || aud.name || `שמע מספר ${aud.id}`}
                                        </option>
                                    ))}
                                </select>
                                {hasMoreAudios && (
                                    <button
                                        type="button"
                                        onClick={() => setAudioPage(prev => prev + 1)}
                                        className={styles.loadMoreSelectBtn}
                                        title="טען קטעי שמע נוספים"
                                    >
                                        +
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    <hr className={styles.divider} />

                    {/* 3. שעון חול וטיימר: מתג, זמן לכל שלב, ותצוגה מקדימה חיה */}
                    <div className={styles.timerSection}>
                        <label className={styles.switchRow}>
                            <input
                                type="checkbox"
                                className={styles.switchInput}
                                checked={Boolean(formData.timer_enabled)}
                                onChange={(e) => trackChange({ target: { name: 'timer_enabled', value: e.target.checked } })}
                            />
                            <span className={styles.switchTrack} aria-hidden="true">
                                <span className={styles.switchThumb} />
                            </span>
                            <span className={styles.switchText}>
                                <span className={styles.switchTitle}><Icon name="hourglass" /> שעון חול וטיימר</span>
                                <span className={styles.switchHint}>
                                    לכל שלב (חידה) יהיה זמן קצוב. סיום בזמן פותח את השלב הבא ומעניק בונוס נקודות.
                                </span>
                            </span>
                        </label>

                        {formData.timer_enabled && (
                            <div className={styles.timerDetails}>
                                <div className={styles.timerField}>
                                    <label className={styles.label} htmlFor="timer_minutes">זמן לכל שלב (בדקות):</label>
                                    <input
                                        id="timer_minutes"
                                        type="number"
                                        name="timer_minutes"
                                        step="0.5"
                                        min="0.5"
                                        max="120"
                                        value={formData.timer_minutes}
                                        onChange={trackChange}
                                        required
                                        className={styles.input}
                                    />
                                    <span className={styles.fieldHint}>אפשר לקבוע זמן שונה לשלב מסוים בעמוד עריכת החידות.</span>
                                </div>
                                <HourglassDemo stageMinutes={formData.timer_minutes} />
                            </div>
                        )}
                    </div>
                    </section>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className={`${styles.submitButton} ${loading ? styles.loadingBtn : ''}`}
                >
                    {loading ? 'שומר חדר...' : (isEdit ? ' שמור שינויים' : 'המשך לשלב 2: הוספת חידות ➔')}
                </button>
            </form>

            {showLeave && (
                <Modal
                    title="יש שינויים שלא נשמרו"
                    message="שינית את הגדרות החדר ועוד לא שמרת. מה לעשות?"
                    confirmText={isEdit ? 'שמור וצא' : 'שמור והמשך'}
                    confirmType="success"
                    onConfirm={handleSaveAndLeave}
                    extraActions={[{ text: 'צא בלי לשמור', type: 'danger', onClick: () => navigate('/developer') }]}
                    showCancel
                    cancelText="חזור לעריכה"
                    onCancel={() => setShowLeave(false)}
                />
            )}
        </div>
    );
};

export default RoomForm;