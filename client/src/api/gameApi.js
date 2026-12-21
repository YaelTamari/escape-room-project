import { apiClient } from './apiClient';

export const enterRoom = async (roomId) => {
    return await apiClient(`/game/room/${roomId}/enter`, 'POST');
};

export const submitPlayerAnswer = async (questionId, player_answer) => {
    return await apiClient(`/game/question/${questionId}/submit`, 'POST', { player_answer });
};

export const finishPlayerRoom = async (roomId) => {
    return await apiClient(`/game/room/${roomId}/finish`, 'POST');
};

// level (12ו): 1 = רמז ראשון, 2 = רמז הצלה מתקדם, 0 = רק הרמזים שכבר נחשפו (בלי ניכוי)
export const requestHint = async (questionId, level = 1) => {
    return await apiClient(`/game/question/${questionId}/hint`, 'POST', { level });
};

// ---- שלב 8: מנוע המשחק בשרת (ה-UI יתחבר בשלבים 9–11) ----

// מתחיל ניסיון בשלב, או מחזיר את הניסיון הפעיל (אחרי רענון השעון לא מתאפס)
export const startStage = async (questionId) => {
    return await apiClient(`/game/question/${questionId}/start`, 'POST');
};

// הדפדפן מדווח שהחול אזל. השרת בודק בעצמו שהזמן באמת נגמר
export const reportStageTimeout = async (questionId) => {
    return await apiClient(`/game/question/${questionId}/timeout`, 'POST');
};

export const getGameProgress = async () => {
    return await apiClient('/game/progress', 'GET');
};

export const getLeaderboard = async () => {
    return await apiClient('/game/leaderboard', 'GET');
};

// ---- שלב 12: אלמנטים משחקיים ----

// ניסיון לפתוח מנעול קודן. השרת בודק את הקוד ומחזיר את התוכן רק אם הוא נכון
export const unlockElement = async (elementId, code) => {
    return await apiClient(`/game/elements/${elementId}/unlock`, 'POST', { code });
};

// "השהה וחזור": השרת מקפיא את שעון החול. /start בחזרה ממשיך מאותה שנייה
export const pauseStage = async (questionId) => {
    return await apiClient(`/game/question/${questionId}/pause`, 'POST');
};

// "נסה שוב": המנעולים של השלב (ושל כל השלבים) ננעלים מחדש
export const relockStage = async (questionId) => {
    return await apiClient(`/game/question/${questionId}/relock`, 'POST');
};

// מנעול שכבר נפתח בעבר (בסיבוב הנוכחי): מחזיר את התוכן שלו בלי קוד
export const openElement = async (elementId) => {
    return await apiClient(`/game/elements/${elementId}/open`, 'POST');
};

// ---- 12ג+12ד: תחנות במפה ----

// חפץ זז: השרת מחזיר את מה שמתחתיו (מגילה, קוד חרוט או X)
export const revealStation = async (elementId, stationId) => {
    return await apiClient(`/game/elements/${elementId}/stations/${stationId}/reveal`, 'POST');
};

// חפץ נעול בקוד: כמו מנעול רגיל, לכל תחנה בנפרד
export const unlockStation = async (elementId, stationId, code) => {
    return await apiClient(`/game/elements/${elementId}/stations/${stationId}/unlock`, 'POST', { code });
};

// תחנה שכבר נפתחה / הוזזה בסיבוב הזה
export const openStation = async (elementId, stationId) => {
    return await apiClient(`/game/elements/${elementId}/stations/${stationId}/open`, 'POST');
};
