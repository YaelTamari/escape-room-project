import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAssets } from '../../api/assetApi';
import BackgroundPicker from '../BackgroundPicker/BackgroundPicker';
import HourglassDemo from '../Hourglass/HourglassDemo';
import styles from './RoomForm.module.css';


const RoomForm = ({ formData, handleChange, handleSubmit, loading, isEdit }) => {
    const navigate = useNavigate();

    // התמונות מנוהלות בתוך BackgroundPicker. כאן נשאר רק השמע
    const [audios, setAudios] = useState([]);
    const [audioPage, setAudioPage] = useState(1);
    const [hasMoreAudios, setHasMoreAudios] = useState(false);

    useEffect(() => {
        const fetchAudios = async () => {
            try {
                const audRes = await getAssets('audio', audioPage, 5);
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
                    onClick={() => navigate('/developer')}
                    className={styles.cancelButton}
                >
                    ביטול וחזרה
                </button>
            </div>

            <form onSubmit={handleSubmit} className={styles.formElement}>
                <div>
                    <label className={styles.label}>שם האתגר (יופיע בלובי):</label>
                    <input
                        type="text"
                        name="title"
                        value={formData.title}
                        onChange={handleChange}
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
                        onChange={handleChange}
                        required
                        className={`${styles.input} ${styles.textarea}`}
                        placeholder="מה סיפור המסגרת? מה מטרת השחקן?"
                    ></textarea>
                </div>

                <hr className={styles.divider} />

                {/* 1. שער הרקעים: בחירה מגלריה או העלאת תמונה חדשה */}
                <div>
                    <label className={styles.label}>תמונת רקע (ללובי ולמשחק עצמו):</label>
                    <BackgroundPicker
                        value={formData.bg_image_id}
                        onChange={(assetId) => handleChange({ target: { name: 'bg_image_id', value: assetId } })}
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
                                onChange={handleChange}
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
                            onChange={(e) => handleChange({ target: { name: 'timer_enabled', value: e.target.checked } })}
                        />
                        <span className={styles.switchTrack} aria-hidden="true">
                            <span className={styles.switchThumb} />
                        </span>
                        <span className={styles.switchText}>
                            <span className={styles.switchTitle}>⏳ שעון חול וטיימר</span>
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
                                    min="1"
                                    max="120"
                                    value={formData.timer_minutes}
                                    onChange={handleChange}
                                    required
                                    className={styles.input}
                                />
                                <span className={styles.fieldHint}>אפשר לקבוע זמן שונה לשלב מסוים בעמוד עריכת החידות.</span>
                            </div>
                            <HourglassDemo stageMinutes={formData.timer_minutes} />
                        </div>
                    )}
                </div>

                <hr className={styles.divider} />

                <div className={styles.flexRow}>
                    <div className={styles.flexChildSmall}>
                        <label className={styles.label}>רמת קושי (1-5):</label>
                        <input type="number" name="difficulty_level" min="1" max="5" value={formData.difficulty_level} onChange={handleChange} required className={styles.input} />
                    </div>
                    <div className={styles.flexChildSmall}>
                        <label className={styles.label}>נקודות דרושות לכניסה:</label>
                        <input type="number" name="min_points_required" min="0" step="10" value={formData.min_points_required} onChange={handleChange} required className={styles.input} />
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className={`${styles.submitButton} ${loading ? styles.loadingBtn : ''}`}
                >
                    {loading ? 'שומר חדר...' : (isEdit ? ' שמור שינויים' : 'המשך לשלב 2: הוספת חידות ➔')}
                </button>
            </form>
        </div>
    );
};

export default RoomForm;