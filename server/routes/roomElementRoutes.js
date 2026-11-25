import express from 'express';
import roomElementController from '../controllers/roomElementController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import ownership from '../middleware/ownershipMiddleware.js';

const router = express.Router();

// ניהול אלמנטים: מנהלים בלבד, ורק בחדרים שהם יצרו.
// (שחקנים מקבלים את האלמנטים של החדר דרך /api/game/room/:roomId/enter)
const devOnly = [authMiddleware.verifyToken, authMiddleware.restrictTo('developer')];

router.get('/:roomId/elements', ...devOnly, ownership.ownsRoomParam('roomId'), roomElementController.getElements);
router.post('/:roomId/elements', ...devOnly, ownership.ownsRoomParam('roomId'), roomElementController.createElement);
router.put('/elements/:id', ...devOnly, ownership.ownsElement, roomElementController.updateElement);
router.delete('/elements/:id', ...devOnly, ownership.ownsElement, roomElementController.deleteElement);

export default router;
