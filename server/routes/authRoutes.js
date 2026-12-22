import express from 'express';
import rateLimit from 'express-rate-limit';
import authController from '../controllers/authController.js';
import authMiddleware from '../middleware/authMiddleware.js';
import { requireSameOrigin } from '../services/sessionService.js';

const router = express.Router();

const limiter = (windowMinutes, limit, message, extra = {}) => rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message },
    ...extra
});

// ניחוש סיסמאות: עד 10 ניסיונות כושלים ב-15 דקות מאותה כתובת. ניסיונות מוצלחים לא נספרים
const authLimiter = limiter(15, 10, 'יותר מדי ניסיונות. נסו שוב בעוד כרבע שעה.', { skipSuccessfulRequests: true });
// הרשמה: 20 בשעה (כולל מוצלחות), כי טעויות בטופס הן חלק רגיל מהדרך
const registerLimiter = limiter(60, 20, 'יותר מדי הרשמות מהכתובת הזו. נסו שוב בעוד שעה.');
// "שכחתי סיסמה": 10 בקשות ב-15 דקות מכתובת. (בנוסף: עד 3 מיילים בשעה לכל משתמש, ב-controller)
const forgotLimiter = limiter(15, 10, 'יותר מדי בקשות איפוס. נסו שוב בעוד כרבע שעה.');
// בדיקת קישור ואיפוס: מונע ניחוש טוקנים
const resetLimiter = limiter(15, 20, 'יותר מדי ניסיונות. נסו שוב בעוד כרבע שעה.');
// רענון חיבור: נקרא אוטומטית, ולכן מגבלה רחבה
const refreshLimiter = limiter(15, 120, 'יותר מדי בקשות. נסו שוב בעוד כמה דקות.');

// כל נתיב שקובע או קורא את עוגיית החיבור בודק שהבקשה הגיעה מהאתר שלנו (הגנת CSRF)
router.post('/register', requireSameOrigin, registerLimiter, authController.register);
router.post('/login', requireSameOrigin, authLimiter, authController.login);
router.post('/refresh', requireSameOrigin, refreshLimiter, authController.refresh);
router.post('/logout', requireSameOrigin, authController.logout);
router.post('/google', requireSameOrigin, authLimiter, authController.googleLogin);
router.post('/google/link', requireSameOrigin, authMiddleware.verifyToken, authLimiter, authController.googleLink);

router.post('/forgot-password', requireSameOrigin, forgotLimiter, authController.forgotPassword);
router.post('/reset-password/check', requireSameOrigin, resetLimiter, authController.checkResetToken);
router.post('/reset-password', requireSameOrigin, resetLimiter, authController.resetPassword);

// "האזור שלי": פרופיל ועדכון פרטים / סיסמה (משתמש מחובר בלבד). החלפת סיסמה מוגבלת כמו התחברות
router.get('/me', authMiddleware.verifyToken, authController.getProfile);
router.put('/me', authMiddleware.verifyToken, authController.updateProfile);
router.put('/me/password', requireSameOrigin, authMiddleware.verifyToken, authLimiter, authController.changePassword);

export default router;
