import express from 'express';
import gameController from '../controllers/gameController.js';
import elementPlayController from '../controllers/elementPlayController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import validationMiddleware from '../middleware/validationMiddleware.js';

const router = express.Router();

// שחקנים משחקים, ומנהלים יכולים להיכנס לכל חדר כדי לבדוק אותו
// (מנהלים פטורים מנעילת min_points, ולא מופיעים בטבלת המובילים)
const canPlay = [authMiddleware.verifyToken, authMiddleware.restrictTo('player', 'developer')];
const roomId = validationMiddleware.validateIdParams('roomId');
const questionId = validationMiddleware.validateIdParams('questionId');
const elementId = validationMiddleware.validateIdParams('elementId');

// חדר
router.post('/room/:roomId/enter', ...canPlay, roomId, gameController.enterRoom);
router.post('/room/:roomId/finish', ...canPlay, roomId, gameController.finishRoom);

// שלב (שאלה)
router.post('/question/:questionId/start', ...canPlay, questionId, gameController.startStage);
router.post('/question/:questionId/hint', ...canPlay, questionId, gameController.requestHint);
router.post('/question/:questionId/submit', ...canPlay, questionId, validationMiddleware.validateAnswerSubmit, gameController.submitAnswer);
router.post('/question/:questionId/timeout', ...canPlay, questionId, gameController.reportTimeout);
router.post('/question/:questionId/pause', ...canPlay, questionId, gameController.pauseStage);     // "השהה וחזור"
router.post('/question/:questionId/relock', ...canPlay, questionId, gameController.relockStage);   // "נסה שוב" נועל מנעולים מחדש

// אלמנטים משחקיים (שלב 12): פתיחת מנעול קודן, וצפייה בתוכן של מנעול שכבר נפתח
router.post('/elements/:elementId/unlock', ...canPlay, elementId, elementPlayController.unlockElement);
router.post('/elements/:elementId/open', ...canPlay, elementId, elementPlayController.openElement);

// לובי
router.get('/progress', ...canPlay, gameController.getProgress);
router.get('/leaderboard', ...canPlay, gameController.getLeaderboard);

export default router;
