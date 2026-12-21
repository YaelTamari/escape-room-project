import express from 'express';
import { getAssetsPaginated, getAssetById, uploadBackgroundImage, uploadAudio } from '../controllers/assetController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { uploadSingleImage, uploadSingleAudio } from '../middleware/uploadMiddleware.js';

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

// העלאת שמע / הקלטה (12ה): מנהלים בלבד, שדה הקובץ נקרא "audio"
router.post(
    '/upload-audio',
    authMiddleware.verifyToken,
    authMiddleware.restrictTo('developer'),
    uploadSingleAudio('audio'),
    uploadAudio
);

router.get('/:id', getAssetById);

export default router;
