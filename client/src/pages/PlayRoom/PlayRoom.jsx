import React, { useState, useEffect, useContext, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
    enterRoom, submitPlayerAnswer, finishPlayerRoom, requestHint,
    startStage, reportStageTimeout, pauseStage, relockStage, unlockElement, openElement
} from '../../api/gameApi';
import Navbar from '../../components/Navbar/Navbar';
import Modal from '../../components/Modal/Modal';
import ScrollPopup from '../../components/ScrollPopup/ScrollPopup';
import LockPuzzleDialog from '../../components/LockPuzzle/LockPuzzleDialog';
import TreasureMap from '../../components/TreasureMap/TreasureMap';
import FlashlightPopup from '../../components/Flashlight/FlashlightPopup';
import Toolbox from '../../components/Toolbox/Toolbox';
import { UI_ICONS } from '../../components/Toolbox/toolIcons';
import SoundPlayer from '../../components/SoundPlayer/SoundPlayer';
import StageTimer from '../../components/StageTimer/StageTimer';
import StageTrack from '../../components/StageTrack/StageTrack';
import StageResult from '../../components/StageResult/StageResult';
import RoomComplete from '../../components/RoomComplete/RoomComplete';
import { starsFor } from '../../utils/stars';
import { AuthContext } from '../../context/auth';
import { assetUrl } from '../../config';
import audioEngine from '../../services/audioEngine';
import { useSound } from '../../hooks/useSound';
import { useCountdown } from '../../hooks/useCountdown';
import { useStageAudio } from '../../hooks/useStageAudio';
import { useCssVariables, cssUrl } from '../../hooks/useCssVariables';
import styles from './PlayRoom.module.css';
import Icon from '../../components/Icon/Icon';

// פסקול ברירת מחדל לחדר עם שעון חול שלא נבחרה לו מוזיקה (החלטה בשלב 7)
const DEFAULT_TENSION_TRACK = '/assets/audio/מתח1.mp3';
const NOTICE_MS = 4500;          // כמה זמן מוצגת הודעה קטנה (למשל "ממשיכים מאיפה שעצרת")

const getSoundtrackUrl = (room) => {
    if (room.bg_audio_url) return assetUrl(room.bg_audio_url);
    if (room.timer_enabled) return assetUrl(DEFAULT_TENSION_TRACK);
    return '';
};

// איזה שלב לשחק: ה-?stage=N מהכתובת אם הוא קיים ופתוח, אחרת השלב שהשרת המליץ עליו
const resolveStageIndex = (questions, requestedStage, currentStage) => {
    const fallback = Math.min(Math.max((currentStage || 1) - 1, 0), Math.max(questions.length - 1, 0));
    const index = requestedStage - 1;
    if (Number.isInteger(index) && index >= 0 && index < questions.length && questions[index].unlocked) return index;
    return fallback;
};

const PlayRoom = () => {
    const { roomId } = useParams();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { updatePoints } = useContext(AuthContext);
    const { playSfx } = useSound();

    // --- החדר ---
    const [gameData, setGameData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [showIntro, setShowIntro] = useState(true);
    const [modalConfig, setModalConfig] = useState(null);
    const [openScroll, setOpenScroll] = useState(null);
    const [openLock, setOpenLock] = useState(null);      // שלב 12: מנעול קודן פתוח בחלון
    const [openMapId, setOpenMapId] = useState(null);
    const [openFlashlight, setOpenFlashlight] = useState(null);   // 12ז: חלון הפנס    // 12ג+12ד: מפה אינטראקטיבית פתוחה
    const [openSound, setOpenSound] = useState(null);    // 12ה: תיבת נגינה שמתנגנת { key, title, url }

    // --- השלב הנוכחי ---
    // stageStatus: idle → starting → playing → success | failed   (או error)
    const [stageStatus, setStageStatus] = useState('idle');
    const [attempt, setAttempt] = useState(null);     // { startedAtMs, timeLimit, clockOffsetMs, hintLevel }
    const [stageResult, setStageResult] = useState(null);
    const [stageError, setStageError] = useState('');
    const [notice, setNotice] = useState('');
    const [answerInput, setAnswerInput] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [isShaking, setIsShaking] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [openingIndex, setOpeningIndex] = useState(-1);
    // מסך סיום החדר (שלב 11), ואילו שלבים שברו שיא בביקור הזה (לתגית "שיא חדש")
    const [showComplete, setShowComplete] = useState(false);
    const [newRecords, setNewRecords] = useState(() => new Set());

    // מונה בקשות: תשובה של בקשה ישנה (למשל אחרי מעבר שלב מהיר) לא תדרוס את המצב החדש
    const requestRef = useRef(0);

    const questions = gameData?.questions || [];
    const requestedStage = Number(searchParams.get('stage'));
    const stageIndex = resolveStageIndex(questions, requestedStage, gameData?.currentStage);
    const currentQ = questions[stageIndex];
    const timerOn = !!attempt?.timeLimit;
    // אלמנטים של השלב הנוכחי: אלה ששויכו אליו, ואלה שמופיעים בכל השלבים (question_id ריק)
    const stageElements = (gameData?.elements || []).filter(el => !el.question_id || el.question_id === currentQ?.id);

    // תמונת הרקע של החדר עוברת ל-CSS כמשתנה (--room-background), העיצוב עצמו ב-PlayRoom.module.css
    const pageRef = useCssVariables({
        '--room-background': cssUrl(assetUrl(gameData?.room?.bg_image_url))
    });

    // יציאה מהחדר: עוצרים פסקול ותקתוק, כדי שלא ימשיכו לנגן בלובי
    useEffect(() => () => {
        requestRef.current += 1;
        audioEngine.stopMusic({ fadeSeconds: 0 });
        audioEngine.stopTicking();
    }, []);

    // הודעה קטנה שנעלמת לבד
    useEffect(() => {
        if (!notice) return undefined;
        const id = setTimeout(() => setNotice(''), NOTICE_MS);
        return () => clearTimeout(id);
    }, [notice]);

    // --- טעינת החדר ---
    useEffect(() => {
        const loadRoom = async () => {
            try {
                const res = await enterRoom(roomId);
                if (res && res.success && res.gameData?.questions?.length) {
                    setGameData(res.gameData);
                } else {
                    setLoadError(res?.message || 'החדר עדיין לא מוכן למשחק.');
                }
            } catch (err) {
                // השרת מחזיר הודעה ברורה (למשל "החדר עדיין נעול, חסרות לך X נקודות")
                setLoadError(err?.message || 'לא הצלחנו לפתוח את החדר. נסו שוב בעוד רגע.');
            } finally {
                setLoading(false);
            }
        };
        loadRoom();
    }, [roomId]);

    // הכתובת תמיד מראה את השלב שמשחקים (?stage=N), כך שרענון חוזר לאותו שלב
    useEffect(() => {
        if (!gameData) return;
        if (requestedStage !== stageIndex + 1) {
            setSearchParams({ stage: String(stageIndex + 1) }, { replace: true });
        }
    }, [gameData, requestedStage, stageIndex, setSearchParams]);

    const showModal = (title, message, type, onConfirm = null, onCancel = null, cancelText = null) => {
        setModalConfig({
            title, message, confirmType: type, cancelText,
            showCancel: !!cancelText,
            onConfirm: () => { setModalConfig(null); if (onConfirm) onConfirm(); },
            onCancel: () => { setModalConfig(null); if (onCancel) onCancel(); }
        });
    };

    // מעדכן את מצב השלבים בדפדפן אחרי הצלחה (בלי לטעון את החדר מחדש)
    const markStageSolved = (index, bestScore) => {
        setGameData(prev => {
            const next = prev.questions.map((q, i) => {
                if (i === index) return { ...q, completed: true, best_score: bestScore };
                if (i === index + 1) return { ...q, unlocked: true };
                return q;
            });
            return { ...prev, questions: next };
        });
    };

    // --- התחלת שלב: השרת יוצר ניסיון, או מחזיר את הניסיון הפעיל אחרי רענון ---
    // resume: חזרה מהשהיה בלי לצאת מהחדר. לא מנקים את השעון ואת התשובה שהוקלדה,
    // כדי שהחול לא "יקפוץ" לרגע למלא. השרת מחזיר startedAt מעודכן, והספירה ממשיכה מאותה שנייה
    const beginStage = useCallback(async (index, { resume = false } = {}) => {
        const question = gameData?.questions?.[index];
        if (!question) return;
        const requestId = ++requestRef.current;

        setStageStatus('starting');
        setStageError('');
        if (!resume) {
            setStageResult(null);
            setFeedback('');
            setAnswerInput('');
            setAttempt(null);
        }

        try {
            const sentAt = Date.now();
            const res = await startStage(question.id);
            const receivedAt = Date.now();
            if (requestId !== requestRef.current) return;   // בינתיים עברו לשלב אחר

            const a = res.attempt;
            // ההפרש בין שעון השרת לשעון הדפדפן. אמצע זמן הבקשה הוא ההערכה הטובה ביותר לרגע ש-serverNow נמדד
            const clockOffsetMs = Date.parse(a.serverNow) - (sentAt + receivedAt) / 2;
            setAttempt({
                startedAtMs: Date.parse(a.startedAt),
                timeLimit: a.timeLimit,
                clockOffsetMs,
                hintLevel: a.hintLevel,
                attemptId: a.attemptId
            });
            setStageStatus('playing');

            if (res.resumed) setNotice('ממשיכים מאיפה שעצרת. השעון לא התאפס.');
            else if (res.previousTimedOut) setNotice('הניסיון הקודם בשלב הזה פג. התחלנו ניסיון חדש.');

            // הפסקול: מתחיל עם השלב (אחרי הצלחה או כישלון הוא דועך, ומתחיל שוב כאן)
            const soundtrack = getSoundtrackUrl(gameData.room);
            if (soundtrack && !audioEngine.isMusicPlaying()) audioEngine.playMusic(soundtrack);
        } catch (err) {
            if (requestId !== requestRef.current) return;
            if (err?.stageLocked) {
                // השלב נעול (למשל כתובת ישנה): חוזרים לשלב שהשרת ממליץ עליו
                setNotice('השלב הזה עדיין נעול. עברנו לשלב הפתוח שלך.');
                setSearchParams({ stage: String(gameData.currentStage || 1) }, { replace: true });
                setStageStatus('idle');
                return;
            }
            setStageError(err?.message || 'לא הצלחנו להתחיל את השלב. נסו שוב.');
            setStageStatus('error');
        }
    }, [gameData, setSearchParams]);

    // מתחילים שלב כשנכנסים לחדר (אחרי מסך הפתיחה) וכשמספר השלב בכתובת משתנה.
    // התלות ב-roomKey ולא ב-gameData: עדכון מצב השלבים אחרי הצלחה לא צריך להתחיל שלב מחדש
    const beginStageRef = useRef(beginStage);
    beginStageRef.current = beginStage;
    const roomKey = gameData?.room?.id;
    useEffect(() => {
        if (!showIntro && roomKey) beginStageRef.current(stageIndex);
    }, [showIntro, roomKey, stageIndex]);

    // --- סוף שלב ---
    const endStageAudio = () => {
        audioEngine.stopTicking();
        audioEngine.stopMusic({ fadeSeconds: 1.2 });
    };

    const showFailure = () => {
        setStageStatus('failed');
        endStageAudio();
        playSfx('wrong');
    };

    // החול אזל בדפדפן: מדווחים לשרת, והוא בודק בעצמו
    const handleExpire = async () => {
        const question = currentQ;
        const requestId = requestRef.current;
        try {
            await reportStageTimeout(question.id);
            if (requestId !== requestRef.current) return;
            showFailure();
        } catch (err) {
            if (requestId !== requestRef.current) return;
            if (err?.attempt) {
                // לפי השרת עוד נשאר זמן (השעון של המחשב לא מדויק): מסנכרנים וממשיכים
                setAttempt(prev => ({
                    ...prev,
                    clockOffsetMs: Date.parse(err.attempt.serverNow) - Date.now()
                }));
                return;
            }
            showFailure();
        }
    };

    const { remainingSeconds, ratio, phase } = useCountdown({
        startedAt: attempt?.startedAtMs,
        totalSeconds: attempt?.timeLimit || 0,
        running: timerOn && stageStatus === 'playing',
        clockOffsetMs: attempt?.clockOffsetMs || 0,
        onExpire: handleExpire
    });

    // הפסקול נכנס למתח ב-15% האחרונים, יחד עם הפעימה האדומה של החול
    useStageAudio({ active: timerOn && stageStatus === 'playing', phase, ratio });

    // --- פעולות השחקן ---
    // "השהה וחזור": השעון נעצר מיד בדפדפן (stageStatus='paused' עוצר את useCountdown ואת החול),
    // ובמקביל נשמרת השהיה בשרת. בחזרה לחדר (או "הישאר במשחק") הזמן ממשיך מאותה שנייה
    const handlePauseAndExit = () => {
        const wasPlaying = stageStatus === 'playing';
        if (wasPlaying) {
            setStageStatus('paused');
            audioEngine.stopTicking();
            audioEngine.stopMusic({ fadeSeconds: 0.6 });
            if (currentQ) {
                pauseStage(currentQ.id).catch(() => {
                    setNotice('לא הצלחנו לעצור את השעון בשרת. אם תצאו, החול עלול להמשיך לזרום.');
                });
            }
        }
        const pauseNote = wasPlaying && timerOn
            ? ' שעון החול נעצר, וכשתחזרו הוא ימשיך בדיוק מאותה שנייה.'
            : '';
        showModal(
            <><Icon name="castle" /> נסיגה למחנה</>,
            `בטוח שברצונך לצאת? ההתקדמות שלך נשמרה ביומן.${pauseNote}`,
            'primary',
            () => navigate('/lobby'),
            () => { if (wasPlaying) beginStage(stageIndex, { resume: true }); },
            'הישאר במשחק'
        );
    };

    // "נסה שוב": מנעולי השלב (וגם אלה שבכל השלבים) ננעלים מחדש, ואז השלב מתחיל מההתחלה
    const handleRetry = async () => {
        const question = currentQ;
        if (question) {
            try {
                await relockStage(question.id);
                setGameData(prev => ({
                    ...prev,
                    elements: prev.elements.map(el => (
                        !el.question_id || el.question_id === question.id ? { ...el, unlocked: false, opened: {} } : el
                    ))
                }));
            } catch { /* אם הנעילה נכשלה, השלב עדיין מתחיל מחדש */ }
        }
        goToStage(stageIndex);
    };

    // --- רמזים מדורגים (12ו) ---
    // hint_count מגיע מהשרת בלי הרמזים עצמם. הדרגה שנחשפה שמורה בניסיון (attempt.hintLevel).
    // הרמזים שכבר נחשפו נשמרים כאן לפי הניסיון, כך ש"הצג רמזים" לא פונה שוב לשרת.
    const [revealedHints, setRevealedHints] = useState({ attemptId: null, list: [] });
    const hintCount = currentQ?.hint_count ?? 1;          // שרת ישן בלי hint_count: מתנהג כמו קודם
    const hintCost = currentQ?.second_hint_cost ?? 2;
    const hintLevel = attempt?.hintLevel || 0;
    const nextHint = hintLevel < hintCount ? hintLevel + 1 : 0;   // 0 = אין עוד רמזים לחשוף
    const hintButtonLabel = hintCount === 0 ? 'רמז'
        : nextHint === 1 ? 'רמז 1 (−1)'
        : nextHint === 2 ? `רמז 2 (−${hintCost})`
        : hintLevel > 1 ? 'הצג רמזים שנחשפו' : 'הצג את הרמז שנחשף';

    const showHints = (list, { justRevealed, penalty }) => {
        const message = list.length === 0
            ? <p className={styles.hintText}>לשלב הזה אין רמז. סמכו על האינסטינקט שלכם.</p>
            : (
                <div className={styles.hintList}>
                    {list.map((text, i) => (
                        <div key={i} className={`${styles.hintCard} ${i === 1 ? styles.hintCardAdvanced : ''} ${justRevealed === i + 1 ? styles.hintCardNew : ''}`}>
                            <span className={styles.hintLabel}><Icon name="hint" size="xs" /> {i === 0 ? 'רמז 1' : 'רמז 2 · רמז הצלה'}</span>
                            <p className={styles.hintText}>{text}</p>
                        </div>
                    ))}
                    {penalty > 0 && (
                        <p className={styles.hintNote}>
                            {penalty === 1 ? 'הרמז הוריד נקודה אחת' : `הרמזים הורידו ${penalty} נקודות`} מהציון של השלב
                        </p>
                    )}
                </div>
            );
        showModal(list.length > 1 ? 'לחישות מהאפלה' : 'לחישה מהאפלה', message, 'primary');
    };

    const handleGetHint = async () => {
        if (!currentQ) return;
        const cached = revealedHints.attemptId && revealedHints.attemptId === attempt?.attemptId ? revealedHints.list : [];
        // אין רמז חדש לחשוף, והרמזים כבר אצלנו: מציגים בלי לפנות לשרת
        if (!nextHint && cached.length >= hintLevel && hintCount > 0) {
            showHints(cached, { penalty: null });
            return;
        }
        try {
            const res = await requestHint(currentQ.id, nextHint || 0);
            if (!res.success) return;
            const list = res.hints || (res.hint_text ? [res.hint_text] : []);
            setAttempt(prev => (prev ? { ...prev, hintLevel: res.hintLevel } : prev));
            setRevealedHints({ attemptId: res.attemptId ?? attempt?.attemptId, list });
            showHints(list, { justRevealed: res.charged ? res.hintLevel : 0, penalty: res.charged ? res.penalty : null });
        } catch {
            showModal('שגיאה', 'לא הצלחנו למשוך רמז כרגע.', 'danger');
        }
    };

    const handleAnswerSubmit = async (e) => {
        e.preventDefault();
        if (submitting || stageStatus !== 'playing' || !currentQ) return;
        const index = stageIndex;
        const requestId = requestRef.current;
        setSubmitting(true);

        try {
            const res = await submitPlayerAnswer(currentQ.id, answerInput);
            if (requestId !== requestRef.current) return;

            if (res.timedOut) {
                showFailure();
                return;
            }

            if (!res.isCorrect) {
                // משוב מיידי: רטט עדין והבהוב אדום בשדה, צליל עמום, והודעה קצרה מתחת לשדה
                playSfx('wrong');
                setIsShaking(true);
                setFeedback(res.message);
                return;
            }

            // הצלחה
            setStageStatus('success');
            setAnswerInput('');
            setFeedback('');
            endStageAudio();
            // פתרון ראשון: רצף הצלילים של המנעול העתיק (מפתח, סיבוב, קשת, צלצול),
            // מתוזמן בדיוק לאנימציה. פתרון חוזר (המנעול כבר פתוח): רק צליל ההצלחה
            playSfx(res.firstCompletion ? 'lockOpen' : 'success');
            if (res.pointsEarned) updatePoints(res.pointsEarned);
            if (res.improved && !res.firstCompletion) {
                setNewRecords(prev => new Set(prev).add(index + 1));
            }

            const nextWasLocked = !!questions[index + 1] && !questions[index + 1].unlocked;
            markStageSolved(index, res.bestScore);
            if (res.nextUnlocked && nextWasLocked) setOpeningIndex(index + 1);
            setStageResult(res);
        } catch (err) {
            showModal('שגיאה', err?.message || 'אפלה ירדה על השרת, נסה שוב.', 'danger');
        } finally {
            setSubmitting(false);
        }
    };

    const goToStage = (index) => {
        setOpeningIndex(-1);
        if (index === stageIndex) beginStage(index);
        else setSearchParams({ stage: String(index + 1) });
    };

    // סיום החדר: במקום לחזור מיד ללובי, מציגים את מסך הסיום עם פירוט השלבים והכוכבים
    const handleFinishRoom = async () => {
        try { await finishPlayerRoom(roomId); } catch { /* הסיום כבר נשמר בשרת עם התשובה האחרונה */ }
        setStageStatus('complete');
        setShowComplete(true);
        const total = questions.reduce((sum, q) => sum + (q.best_score || 0), 0);
        const max = questions.reduce((sum, q) => sum + (q.max_score || 0), 0);
        playSfx(`stars${starsFor(total, max)}`);
    };

    const handleImproveRecords = () => {
        setShowComplete(false);
        goToStage(0);
    };

    // מנעול שנפתח: מעדכנים את האלמנט בחדר, כדי שהאייקון יתחלף למנעול פתוח
    const markElementUnlocked = (elementId) => {
        setGameData(prev => ({
            ...prev,
            elements: prev.elements.map(el => (el.id === elementId ? { ...el, unlocked: true } : el))
        }));
    };

    // תחנה במפה שהוזזה או נפתחה: נשמרת עד סוף הסיבוב, כך שסגירה ופתיחה של המפה לא מחזירות אותה
    const markStationOpened = (elementId, stationId, data) => {
        setGameData(prev => ({
            ...prev,
            elements: prev.elements.map(el => (
                el.id === elementId ? { ...el, opened: { ...(el.opened || {}), [stationId]: data } } : el
            ))
        }));
    };

    const handleElementClick = (element) => {
        if (element.element_type === 'lock') {
            setOpenLock(element);
            return;
        }
        if (element.element_type === 'map') {
            playSfx('scrollOpen');
            setOpenMapId(element.id);
            return;
        }
        if (element.element_type === 'flashlight') {
            setOpenFlashlight(element);
            return;
        }
        if (element.element_type === 'audio') {
            const cfg = typeof element.config === 'string' ? JSON.parse(element.config) : element.config || {};
            setOpenSound({ key: `${element.id}-${Date.now()}`, title: cfg.title || element.button_label, url: cfg.url, bedUrl: cfg.bed_url });
            return;
        }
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
                        <img src={fullUrl} alt={element.button_label || 'element'} className={styles.popupImage} />
                    ) : (
                        <p className={styles.popupError}>שגיאה: לא נמצא נתיב קובץ תקין באלמנט</p>
                    )}
                </div>
            );
            showModal(element.button_label, imageHtml, 'primary');
        }
    };

    // הלחיצה על "היכנס" היא גם הלחיצה שמשחררת את השמע בדפדפן (מדיניות autoplay).
    // השלב עצמו מתחיל ב-effect שלמעלה, ברגע ש-showIntro הופך ל-false
    const handleEnterRoom = () => {
        audioEngine.unlock();
        setShowIntro(false);
    };

    if (loading) return <div className={styles.loading}><Icon name="candle" /> מדליק את הלפידים ופותח את שערי החדר...</div>;

    // החדר לא נטען (נעול לפי ניקוד, אין בו שאלות, או שגיאת שרת): מסך מסודר במקום עמוד לבן
    if (loadError || !gameData) {
        return (
            <div className={styles.pageContainer}>
                <Navbar />
                <div className={styles.introScreen}>
                    <div className={styles.introBox} role="alert">
                        <h1 className={styles.introTitle}>השער עדיין נעול <Icon name="lock" /></h1>
                        <p className={styles.introDesc}>{loadError || 'החדר עדיין לא מוכן למשחק.'}</p>
                        <button type="button" onClick={() => navigate('/lobby')} className={styles.startBtn}>
                            <Icon name="castle" /> חזרה לכל החדרים
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const room = gameData.room;
    const pauseButton = (
        <button type="button" onClick={handlePauseAndExit} className={styles.pauseButton}>
            <Icon name="castle" size="xs" /> השהה וחזור
        </button>
    );
    const inputClasses = [styles.inputField, isShaking ? styles.answerWrong : ''].filter(Boolean).join(' ');
    const dialogOpen = stageStatus === 'success' || stageStatus === 'failed';

    return (
        <div ref={pageRef} className={styles.pageContainer}>
            <Navbar />

            {showIntro ? (
                <div className={styles.introScreen}>
                    <div className={styles.introBox}>
                        <h1 className={styles.introTitle}>{room.title}</h1>
                        <p className={styles.introDesc}>
                            {room.description || 'האם תצליחו לפתור את התעלומה ולצאת בזמן?'}
                        </p>
                        <p className={styles.introMeta}>
                            {room.timer_enabled
                                ? <><Icon name="hourglass" /> שעון חול לכל שלב · {questions.length} שלבים</>
                                : <><Icon name="candle" /> ללא הגבלת זמן · {questions.length} שלבים</>}
                        </p>
                        <button type="button" onClick={handleEnterRoom} className={styles.startBtn}>
                            היכנס אל הלא נודע <Icon name="lantern1" />
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <div className={`${styles.gameLayout} ${room.timer_enabled ? styles.withTimer : ''}`}>
                        {/* תיבת הכלים: הכלים של השלב צפים מתיבת אוצר (בצד, ובמובייל בפס העליון) */}
                        <Toolbox key={`tools-${stageIndex}`} elements={stageElements} onUse={handleElementClick} playSfx={playSfx} />

                        {/* החידה המרכזית */}
                        <div key={`card-${stageIndex}`} className={styles.mainCard}>
                            <div className={styles.cardHeader}>
                                <div className={styles.headerText}>
                                    <h1 className={styles.roomTitle}>{room.title}</h1>
                                    <div className={styles.stepIndicator}>
                                        ✦ שלב {stageIndex + 1} מתוך {questions.length} ✦
                                        <span className={styles.maxScore}>עד {currentQ?.max_score ?? 7} נקודות</span>
                                    </div>
                                </div>

                            </div>

                            {/* חדר בלי שעון: "ללא הגבלת זמן" ו"השהה וחזור" בפס אחד מסודר בתוך הכרטיס */}
                            {!room.timer_enabled && (
                                <div className={styles.cardTopBar}>
                                    <span className={styles.untimed}><Icon name="candle" /> ללא הגבלת זמן</span>
                                    {pauseButton}
                                </div>
                            )}

                            <StageTrack
                                stages={questions}
                                currentIndex={stageIndex}
                                openingIndex={openingIndex}
                                onSelect={goToStage}
                                disabled={dialogOpen || stageStatus === 'starting'}
                            />

                            {notice && <p className={styles.notice} role="status">{notice}</p>}

                            {stageStatus === 'error' ? (
                                <div className={styles.stageError} role="alert">
                                    <p>{stageError}</p>
                                    <button type="button" onClick={() => beginStage(stageIndex)} className={styles.submitButton}>
                                        נסו שוב
                                    </button>
                                </div>
                            ) : (
                                <>
                                    {/* רסיס העלילה */}
                                    {currentQ?.story_text && (
                                        <div className={styles.loreBox}>
                                            <h3 className={styles.loreTitle}><Icon name="scroll" size="md" /> הצעד הבא לפתרון האתגר</h3>
                                            <p className={styles.storyText}>{currentQ.story_text}</p>
                                        </div>
                                    )}

                                    {/* החידה: אזור נפרד מהסיפור, עם קו מפריד מעוטר */}
                                    <div className={styles.riddleDivider} aria-hidden="true"><span>✦ החידה ✦</span></div>
                                    <h2 className={styles.questionText}>{currentQ?.question_text}</h2>

                                    <form onSubmit={handleAnswerSubmit} className={styles.form}>
                                        <input
                                            type="text"
                                            value={answerInput}
                                            onChange={(e) => { setAnswerInput(e.target.value); if (feedback) setFeedback(''); }}
                                            onAnimationEnd={() => setIsShaking(false)}
                                            placeholder="הקש את הפתרון שלך כאן..."
                                            aria-label="התשובה שלך"
                                            aria-invalid={!!feedback}
                                            aria-describedby={feedback ? 'answer-feedback' : undefined}
                                            required
                                            disabled={stageStatus !== 'playing'}
                                            className={inputClasses}
                                        />

                                        <p id="answer-feedback" className={styles.feedback} role="status" aria-live="polite">
                                            {feedback}
                                        </p>

                                        <div className={styles.actionButtonsRow}>
                                            <button type="submit" className={styles.submitButton} disabled={stageStatus !== 'playing' || submitting}>
                                                {submitting ? 'בודק...' : 'בדוק תשובה'}
                                            </button>
                                            <button type="button" onClick={handleGetHint} className={`${styles.hintButton} ${nextHint === 2 ? styles.hintButtonAdvanced : ''}`} disabled={stageStatus !== 'playing'}>
                                                <img src={UI_ICONS.hint} alt="" aria-hidden="true" className={styles.hintIcon} />
                                                {hintButtonLabel}
                                            </button>
                                        </div>
                                    </form>

                                </>
                            )}
                        </div>

                        {/* שעון השלב: עמודה דביקה בצד (דסקטופ) או פס עליון (מובייל), גלוי כל הזמן.
                            !! חשוב: timer_enabled מגיע מה-DB כמספר 0, ו-React מציג "0" אם כותבים {0 && ...} */}
                        {/* כפתור "השהה וחזור" נדבק לעמודה הזו יחד עם שעון החול (ובמובייל לפס העליון).
                            בחדר בלי שעון הוא יושב לבד באותה עמודה דביקה */}
                        {room.timer_enabled ? (
                            <StageTimer
                                remainingSeconds={remainingSeconds}
                                totalSeconds={attempt?.timeLimit}
                                running={stageStatus === 'playing'}
                                paused={stageStatus === 'paused'}
                            >
                                {pauseButton}
                            </StageTimer>
                        ) : null}
                    </div>
                </>
            )}

            {stageStatus === 'success' && stageResult && (
                <StageResult
                    variant="success"
                    result={stageResult}
                    successMessage={currentQ?.success_message}
                    hasNext={stageIndex + 1 < questions.length}
                    onNext={() => goToStage(stageIndex + 1)}
                    onFinish={handleFinishRoom}
                    onRetry={handleRetry}
                    onExit={() => navigate('/lobby')}
                />
            )}

            {stageStatus === 'failed' && (
                <StageResult
                    variant="failure"
                    previousBest={currentQ?.best_score || 0}
                    onRetry={handleRetry}
                    onExit={() => navigate('/lobby')}
                />
            )}

            {showComplete && (
                <RoomComplete
                    roomTitle={room.title}
                    stages={questions.map((q, i) => ({
                        stage: i + 1,
                        bestScore: q.best_score || 0,
                        maxScore: q.max_score || 7,
                        newRecord: newRecords.has(i + 1)
                    }))}
                    bestTotal={questions.reduce((sum, q) => sum + (q.best_score || 0), 0)}
                    maxTotal={questions.reduce((sum, q) => sum + (q.max_score || 7), 0)}
                    onLobby={() => navigate('/lobby')}
                    onImprove={handleImproveRecords}
                />
            )}

            {modalConfig && (
                <Modal
                    title={modalConfig.title} message={modalConfig.message}
                    onConfirm={modalConfig.onConfirm} confirmType={modalConfig.confirmType}
                    onCancel={modalConfig.onCancel} cancelText={modalConfig.cancelText}
                    showCancel={modalConfig.showCancel}
                />
            )}

            {openFlashlight && (
                <FlashlightPopup key={openFlashlight.id} element={openFlashlight} playSfx={playSfx} onClose={() => setOpenFlashlight(null)} />
            )}

            {openMapId && gameData.elements.some(el => el.id === openMapId) && (
                <TreasureMap
                    key={openMapId}
                    element={gameData.elements.find(el => el.id === openMapId)}
                    opened={gameData.elements.find(el => el.id === openMapId).opened || {}}
                    onOpened={(stationId, data) => markStationOpened(openMapId, stationId, data)}
                    onRevealScroll={({ title, text }) => {
                        playSfx('scrollOpen');
                        setOpenScroll({ key: `map-${openMapId}-${Date.now()}`, title, text });
                    }}
                    playSfx={playSfx}
                    onClose={() => setOpenMapId(null)}
                />
            )}

            {openLock && (
                <LockPuzzleDialog
                    key={openLock.id}
                    title={openLock.button_label}
                    config={openLock.config}
                    unlocked={!!gameData.elements.find(el => el.id === openLock.id)?.unlocked}
                    unlock={(code) => unlockElement(openLock.id, code)}
                    open={() => openElement(openLock.id)}
                    playSfx={playSfx}
                    onUnlocked={() => markElementUnlocked(openLock.id)}
                    onRevealScroll={({ title, text }) => {
                        playSfx('scrollOpen');
                        setOpenScroll({ key: `lock-${openLock.id}-${Date.now()}`, title, text });
                    }}
                    onClose={() => setOpenLock(null)}
                />
            )}

            {openSound && (
                <SoundPlayer key={openSound.key} title={openSound.title} url={openSound.url} bedUrl={openSound.bedUrl} onClose={() => setOpenSound(null)} />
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
