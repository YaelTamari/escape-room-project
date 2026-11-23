import express from 'express';
import { getAssetsPaginated, getAssetById, uploadBackgroundImage } from '../controllers/assetController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { uploadSingleImage } from '../middleware/uploadMiddleware.js';

const router = express.Router();

router.get('/', getAssetsPaginated);

// העלאת תמונת רקע: מנהלים בלבד, שדה הקובץ נקרא "image"
router.post(
    '/upload',
    authMiddleware.verifyToken,
    authMiddleware.restrictTo('developer'),
    uploadSingleImage('image'),
    uploadBackgroundImage
);

router.get('/:id', getAssetById);

export default router;
