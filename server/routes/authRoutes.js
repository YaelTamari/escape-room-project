import express from 'express';
import rateLimit from 'express-rate-limit';
import authController from '../controllers/authController.js';
import authMiddleware from '../middleware/authMiddleware.js';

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

// הרשמה: מגבלה נפרדת ורחבה יותר (20 בשעה, כולל הרשמות מוצלחות), כי טעויות בטופס הן חלק רגיל מהדרך
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'יותר מדי הרשמות מהכתובת הזו. נסו שוב בעוד שעה.' }
});

router.post('/register', registerLimiter, authController.register);
router.post('/login', authLimiter, authController.login);

// "האזור שלי": פרופיל ועדכון פרטים / סיסמה (משתמש מחובר בלבד). החלפת סיסמה מוגבלת כמו התחברות
router.get('/me', authMiddleware.verifyToken, authController.getProfile);
router.put('/me', authMiddleware.verifyToken, authController.updateProfile);
router.put('/me/password', authMiddleware.verifyToken, authLimiter, authController.changePassword);

export default router;
