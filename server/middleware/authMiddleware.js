import jwt from 'jsonwebtoken';
import JWT_SECRET from '../config/auth.js';
import UserModel from '../models/userModel.js';
import { sendServerError } from '../utils/httpErrors.js';

// מאמת את הטוקן, ואז קורא מה-DB את התפקיד העדכני של המשתמש.
// כך שינוי הרשאה (למשל הורדת מנהל/ת לשחקן) נכנס לתוקף בשרת מיד,
// ולא רק כשהטוקן הישן פג.
const verifyToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ success: false, message: "גישה נדחתה. חסר טוקן אבטחה" });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, JWT_SECRET);
    } catch {
        // 401 (ולא 403): הלקוח מזהה את זה כ"צריך להתחבר מחדש" ומנתק אוטומטית
        return res.status(401).json({ success: false, message: "טוקן לא תקף או פג תוקף" });
    }

    try {
        const user = await UserModel.findPublicById(decoded.id);
        if (!user) {
            return res.status(401).json({ success: false, message: "המשתמש לא קיים יותר, יש להתחבר מחדש" });
        }
        req.user = { id: user.id, role: user.role, username: user.username };
        next();
    } catch (err) {
        sendServerError(res, err, 'שגיאה באימות המשתמש');
    }
};

const restrictTo = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "גישה אסורה. אין לך הרשאות מתאימות לביצוע פעולה זו"
            });
        }
        next();
    };
};

export default { verifyToken, restrictTo };
