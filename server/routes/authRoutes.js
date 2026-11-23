import express from 'express';
import rateLimit from 'express-rate-limit';
import authController from '../controllers/authController.js';

const router = express.Router();

// הגנה מפני ניחוש סיסמאות: עד 10 ניסיונות כושלים ב-15 דקות מאותה כתובת.
// ניסיונות מוצלחים לא נספרים, כך שמשתמש רגיל לא ייחסם.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'יותר מדי ניסיונות. נסו שוב בעוד כרבע שעה.' }
});

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);

export default router;
