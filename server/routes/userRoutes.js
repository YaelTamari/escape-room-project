import express from 'express';
import userController from '../controllers/userController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

// ניהול משתמשים: מנהלים בלבד
router.use(authMiddleware.verifyToken, authMiddleware.restrictTo('developer'));

router.get('/', userController.listUsers);
router.patch('/:id/role', userController.updateUserRole);

export default router;
