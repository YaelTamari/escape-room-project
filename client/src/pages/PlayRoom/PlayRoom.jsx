import React, { useState, useEffect, useContext } from 'react'; // הוספתי את useContext
import { useParams, useNavigate } from 'react-router-dom';
import { enterRoom, submitPlayerAnswer, finishPlayerRoom, requestHint } from '../../api/gameApi';
import Navbar from '../../components/Navbar/Navbar';
import Modal from '../../components/Modal/Modal';
import ScrollPopup from '../../components/ScrollPopup/ScrollPopup';
import { AuthContext } from '../../context/AuthContext';
import { assetUrl } from '../../config';
import audioEngine from '../../services/audioEngine';
import { useSound } from '../../hooks/useSound';

// פסקול ברירת מחדל לחדר עם שעון חול שלא נבחרה לו מוזיקה (החלטה בשלב 7)
const DEFAULT_TENSION_TRACK = '/assets/audio/מתח1.mp3';

const getSoundtrackUrl = (room) => {
    if (room.bg_audio_url) return assetUrl(room.bg_audio_url);
    if (room.timer_enabled) return assetUrl(DEFAULT_TENSION_TRACK);
    return '';
};
import { useCssVariables, cssUrl } from '../../hooks/useCssVariables';
import styles from './PlayRoom.module.css';

const PlayRoom = () => {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const [gameData, setGameData] = useState(null);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answerInput, setAnswerInput] = useState('');
    const [loading, setLoading] = useState(true);
    const [modalConfig, setModalConfig] = useState(null);
    const [showIntro, setShowIntro] = useState(true);
    const [openScroll, setOpenScroll] = useState(null); // { title, text } של המגילה הפתוחה
    const [loadError, setLoadError] = useState('');      // הודעה כשהחדר לא נטען (במקום מסך לבן)
    const { updatePoints } = useContext(AuthContext);
    const { playSfx } = useSound();

    // יציאה מהחדר: עוצרים פסקול ותקתוק, כדי שלא ימשיכו לנגן בלובי
    useEffect(() => () => {
        audioEngine.stopMusic({ fadeSeconds: 0 });
        audioEngine.stopTicking();
    }, []);

    // תמונת הרקע של החדר עוברת ל-CSS כמשתנה (--room-background), העיצוב עצמו ב-PlayRoom.module.css
    const pageRef = useCssVariables({
        '--room-background': cssUrl(assetUrl(gameData?.room?.bg_image_url))
    });

    useEffect(() => {
        const startGame = async () => {
            try {
                const res = await enterRoom(roomId);
                if (res && res.success && res.gameData?.questions?.length) {
                    setGameData(res.gameData);
                } else {
                    setLoadError(res?.message || 'החדר עדיין לא מוכן למשחק.');
                }
            } catch (err) {
                // השרת מחזיר הודעה ברורה (למשל "בחדר זה עדיין אין שאלות"). אם אין, הודעה כללית
                setLoadError(err?.message || 'לא הצלחנו לפתוח את החדר. נסו שוב בעוד רגע.');
            } finally {
                setLoading(false);
            }
        };
        startGame();
    }, [roomId]);

    const showModal = (title, message, type, onConfirm = null, onCancel = null, cancelText = null) => {
        setModalConfig({
            title, message, confirmType: type, cancelText,
            showCancel: !!cancelText,
            onConfirm: () => { setModalConfig(null); if (onConfirm) onConfirm(); },
            // כפתור הביטול סוגר את החלונית (קודם onCancel לא הועבר, והכפתור "הישאר במשחק" לא עשה כלום)
            onCancel: () => { setModalConfig(null); if (onCancel) onCancel(); }
        });
    };

    const handleExitToLobby = () => {
        showModal('נסיגה למחנה 🏕️', 'בטוח שברצונך לצאת? ההתקדמות שלך נשמרה ביומן.', 'primary', () => navigate('/lobby'), () => {}, 'הישאר במשחק');
    };

    const handleGetHint = async () => {
        const currentQuestion = gameData.questions[currentQuestionIndex];
        try {
            const res = await requestHint(currentQuestion.id);
            if (res.success) showModal('לחישה מהאפלה 💡', res.hint_text, 'primary');
        } catch (err) {
            showModal('שגיאה', 'לא הצלחנו למשוך רמז כרגע.', 'danger');
        }
    };

    const handleAnswerSubmit = async (e) => {
        e.preventDefault();
        const currentQuestion = gameData.questions[currentQuestionIndex];

        try {
            const res = await submitPlayerAnswer(currentQuestion.id, answerInput);
           
            if (res.isCorrect) {
                setAnswerInput('');
                playSfx('success');

                if (res.pointsEarned) {
                    updatePoints(res.pointsEarned);
                }

                if (currentQuestionIndex + 1 < gameData.questions.length) {
                    showModal('נתיב חדש נפתח! 🗝️', res.message, 'success', () => {
                        setCurrentQuestionIndex(prev => prev + 1);
                    });

                } else {
                    // 1. מציגים קודם כל את הודעת ההצלחה של החידה האחרונה מהדאטה-בייס
                    showModal(
                        'החידה האחרונה פוצחה! 🗝️', 
                        res.message || 'הצלחתם לפתור את המשימה!', 
                        'success', 
                        () => {
                            // 2. ברגע שהמשתמש לוחץ "אישור" במודל הראשון, נפתח מיד מודל שני של סיום החדר
                            showModal(
                                '🏆 האתגר הושלם!', 
                                'כל הכבוד! סיימתם את החדר בהצלחה מרובה והצלתם את החבורה.', 
                                'success', 
                                async () => {
                                    // 3. רק ברגע שהוא לוחץ אישור על סיום החדר - מעדכנים את השרת ועוברים ללובי
                                    await finishPlayerRoom(roomId);
                                    navigate('/lobby');
                                }
                            );
                        }
                    );
                }

                // } else {
                //     await finishPlayerRoom(roomId);
                //     showModal('🏆 ניצחון!', 'שרדתם את האתגר ויצאתם לאור!', 'success', () => navigate('/lobby'));
                // }
            } else {
                playSfx('wrong');
                showModal('הדרך חסומה ❌', res.message, 'danger');
            }
        } catch (err) {
            showModal('שגיאה', 'אפלה ירדה על השרת, נסה שוב.', 'danger');
        }
    };

    const handleElementClick = (element) => {
        if (element.element_type === 'scroll') {
            // מגילה נפרשת. הכותרת היא תווית הכפתור שהמנהלת הגדירה
            playSfx('scrollOpen');
            setOpenScroll({ key: `${element.id}-${Date.now()}`, title: element.button_label, text: element.element_text });
        }
        else if (element.element_type === 'image') {
            const rawPath = element.file_url || element.file_path || element.asset_url || element.path;
            
            const fullUrl = assetUrl(rawPath);

            const imageHtml = (
                <div className={styles.imagePopupWrapper}>
                    {fullUrl ? (
                        <img 
                            src={fullUrl} 
                            alt={element.button_label || "element"} 
                            className={styles.popupImage}
                        />
                    ) : (
                        <p className={styles.popupError}>שגיאה: לא נמצא נתיב קובץ תקין באלמנט</p>                    )}
                </div>
            );
            showModal(element.button_label + ' 🗺️', imageHtml, 'primary');
        }
    };

    
    if (loading) return <div className={styles.loading}>מדליק את הלפידים ופותח את שערי החדר... ⏳</div>;
    // החדר לא נטען (למשל אין בו שאלות, או שגיאת שרת): מסך מסודר במקום עמוד לבן
    if (loadError || !gameData) {
        return (
            <div className={styles.pageContainer}>
                <Navbar />
                <div className={styles.introScreen}>
                    <div className={styles.introBox} role="alert">
                        <h1 className={styles.introTitle}>השער עדיין נעול 🔒</h1>
                        <p className={styles.introDesc}>{loadError || 'החדר עדיין לא מוכן למשחק.'}</p>
                        <button type="button" onClick={() => navigate('/lobby')} className={styles.startBtn}>
                            חזרה לכל החדרים
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const currentQ = gameData.questions[currentQuestionIndex];

    // הלחיצה על "היכנס" היא גם הלחיצה שמשחררת את השמע בדפדפן (מדיניות autoplay)
    const handleEnterRoom = () => {
        audioEngine.unlock();
        const soundtrack = getSoundtrackUrl(gameData.room);
        if (soundtrack) audioEngine.playMusic(soundtrack);
        setShowIntro(false);
    };

    return (
        <div ref={pageRef} className={styles.pageContainer}>
            <Navbar />

            {showIntro ? (
                <div className={styles.introScreen}>
                    <div className={styles.introBox}>
                        <h1 className={styles.introTitle}>{gameData.room.title}</h1>
                        <p className={styles.introDesc}>
                            {gameData.room.description || "האם תצליחו לפתור את התעלומה ולצאת בזמן?"}
                        </p>
                        <button onClick={handleEnterRoom} className={styles.startBtn}>
                            היכנס אל הלא נודע 🗝️
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <div className={styles.exitButtonWrapper}>
                        <button onClick={handleExitToLobby} className={styles.exitButton}>
                            השהה וחזור לעמוד האתגרים
                        </button>
                    </div>

                    <div className={styles.gameLayout}>
                       <div className={styles.sidebarFloating}>
                            {gameData.elements && gameData.elements.map(el => (
                                <div
                                    key={el.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => handleElementClick(el)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleElementClick(el); }
                                    }}
                                    className={styles.elementCircle}
                                >
                                    <span>{el.element_type === 'scroll' ? '📜' : '🗺️'}</span>
                                    {el.button_label}
                                </div>
                            ))}
                        </div>

                        {/* החידה המרכזית */}
                        <div key={currentQuestionIndex} className={styles.mainCard}>
                            <h1 className={styles.roomTitle}>{gameData.room.title}</h1>
                            <div className={styles.stepIndicator}>
                                ✦ שלב {currentQuestionIndex + 1} מתוך {gameData.questions.length} ✦
                            </div>
                           
                            {/* רסיס העלילה עם הטקסט המעודכן */}
                            {currentQ.story_text && (
                                <div className={styles.loreBox}>
                                    <h3 className={styles.loreTitle}> הצעד הבא לפתרון האתגר</h3>
                                    <p className={styles.storyText}>{currentQ.story_text}</p>
                                </div>
                            )}

                            <h2 className={styles.questionText}>{currentQ.question_text}</h2>

                            <form onSubmit={handleAnswerSubmit} className={styles.form}>
                                <input
                                    type="text"
                                    value={answerInput}
                                    onChange={(e) => setAnswerInput(e.target.value)}
                                    placeholder="הקש את הפתרון שלך כאן..."
                                    required
                                    className={styles.inputField}
                                />
                               
                                <div className={styles.actionButtonsRow}>
                                    <button type="submit" className={styles.submitButton}>
                                        בדוק תשובה
                                    </button>
                                    <button type="button" onClick={handleGetHint} className={styles.hintButton}>
                                        רמז
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </>
            )}

            {modalConfig && (
                <Modal
                    title={modalConfig.title} message={modalConfig.message}
                    onConfirm={modalConfig.onConfirm} confirmType={modalConfig.confirmType}
                    onCancel={modalConfig.onCancel} cancelText={modalConfig.cancelText}
                    showCancel={modalConfig.showCancel}
                />
            )}

            {openScroll && (
                <ScrollPopup
                    key={openScroll.key}
                    title={openScroll.title}
                    text={openScroll.text}
                    onClose={() => setOpenScroll(null)}
                />
            )}
        </div>
    );
};

export default PlayRoom;