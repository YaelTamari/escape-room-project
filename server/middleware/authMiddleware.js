import jwt from 'jsonwebtoken';
import JWT_SECRET from '../config/auth.js';

const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; 

    if (!token) {
        return res.status(401).json({ success: false, message: "גישה נדחתה. חסר טוקן אבטחה" });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; 
        next();
    } catch (err) {
        // 401 (ולא 403): הלקוח מזהה את זה כ"צריך להתחבר מחדש" ומנתק אוטומטית
        return res.status(401).json({ success: false, message: "טוקן לא תקף או פג תוקף" });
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