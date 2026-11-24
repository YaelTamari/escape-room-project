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

export const requestHint = async (questionId) => {
    return await apiClient(`/game/question/${questionId}/hint`, 'POST');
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
