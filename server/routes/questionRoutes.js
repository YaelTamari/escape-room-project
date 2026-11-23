import express from 'express';
import questionController from '../controllers/questionController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import validationMiddleware from '../middleware/validationMiddleware.js';
import ownership from '../middleware/ownershipMiddleware.js';

const router = express.Router();

const devOnly = [authMiddleware.verifyToken, authMiddleware.restrictTo('developer')];

router.post('/:roomId/questions', ...devOnly, ownership.ownsRoomParam('roomId'), validationMiddleware.validateQuestionInput, questionController.createQuestion);
router.get('/:roomId/questions', ...devOnly, ownership.ownsRoomParam('roomId'), questionController.getRoomQuestions);
router.put('/questions/update/:id', ...devOnly, ownership.ownsQuestion, validationMiddleware.validateQuestionInput, questionController.updateQuestion);
router.delete('/questions/delete/:id', ...devOnly, ownership.ownsQuestion, questionController.deleteQuestion);

export default router;
