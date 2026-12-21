import express from 'express';
import roomController from '../controllers/roomController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import validationMiddleware from '../middleware/validationMiddleware.js';
import ownership from '../middleware/ownershipMiddleware.js';

const router = express.Router();

const devOnly = [authMiddleware.verifyToken, authMiddleware.restrictTo('developer')];

router.get('/', authMiddleware.verifyToken, roomController.getAllRooms);
router.get('/my-rooms', ...devOnly, roomController.getMyRooms);
router.post('/create', ...devOnly, validationMiddleware.validateRoomInput, roomController.createRoom);
router.put('/update/:id', ...devOnly, ownership.ownsRoomParam('id'), validationMiddleware.validateRoomInput, roomController.updateRoom);
router.delete('/delete/:id', ...devOnly, ownership.ownsRoomParam('id'), roomController.deleteRoom);
router.get('/:id', ...devOnly, ownership.ownsRoomParam('id'), roomController.getRoomById);

export default router;
