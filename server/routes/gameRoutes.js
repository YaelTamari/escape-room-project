import express from 'express';
import gameController from '../controllers/gameController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import validationMiddleware from '../middleware/validationMiddleware.js';

const router = express.Router();

// שחקנים משחקים, ומנהלים יכולים להיכנס לכל חדר כדי לבדוק אותו
// (מנהלים פטורים מנעילת min_points, ולא מופיעים בטבלת המובילים)
const canPlay = [authMiddleware.verifyToken, authMiddleware.restrictTo('player', 'developer')];
const roomId = validationMiddleware.validateIdParams('roomId');
const questionId = validationMiddleware.validateIdParams('questionId');

// חדר
router.post('/room/:roomId/enter', ...canPlay, roomId, gameController.enterRoom);
router.post('/room/:roomId/finish', ...canPlay, roomId, gameController.finishRoom);

// שלב (שאלה)
router.post('/question/:questionId/start', ...canPlay, questionId, gameController.startStage);
router.post('/question/:questionId/hint', ...canPlay, questionId, gameController.requestHint);
router.post('/question/:questionId/submit', ...canPlay, questionId, validationMiddleware.validateAnswerSubmit, gameController.submitAnswer);
router.post('/question/:questionId/timeout', ...canPlay, questionId, gameController.reportTimeout);

// לובי
router.get('/progress', ...canPlay, gameController.getProgress);
router.get('/leaderboard', ...canPlay, gameController.getLeaderboard);

export default router;
