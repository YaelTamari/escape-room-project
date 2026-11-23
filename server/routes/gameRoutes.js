import express from 'express';
import gameController from '../controllers/gameController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import validationMiddleware from '../middleware/validationMiddleware.js';

const router = express.Router();

// שחקנים משחקים, ומנהלים יכולים להיכנס לכל חדר כדי לבדוק אותו
// (מנהלים פטורים מנעילת min_points, ולא מופיעים בטבלת המובילים)
const canPlay = [authMiddleware.verifyToken, authMiddleware.restrictTo('player', 'developer')];

router.post('/room/:roomId/enter', ...canPlay, gameController.enterRoom);
router.post('/question/:questionId/hint', ...canPlay, gameController.requestHint);
router.post('/question/:questionId/submit', ...canPlay, validationMiddleware.validateAnswerSubmit, gameController.submitAnswer);
router.post('/room/:roomId/finish', ...canPlay, gameController.finishRoom);

export default router;
