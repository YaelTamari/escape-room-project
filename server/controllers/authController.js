import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import UserModel from '../models/userModel.js';
import JWT_SECRET, { JWT_EXPIRES_IN, BCRYPT_ROUNDS } from '../config/auth.js';
import { sendServerError } from '../utils/httpErrors.js';

// כל מי שנרשם דרך האתר הוא שחקן. התפקיד לעולם לא נלקח מהלקוח.
// מנהלים מוגדרים רק ב-DB (users.role = 'developer'), והשרת מזהה אותם בהתחברות.
const DEFAULT_ROLE = 'player';

const isBcryptHash = (value) => typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);

// השוואה בזמן קבוע של סיסמה ישנה שנשמרה כטקסט גלוי (רק לצורך המעבר ל-bcrypt)
const safeEqual = (a, b) => {
    const bufA = Buffer.from(String(a));
    const bufB = Buffer.from(String(b));
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

// בודק סיסמה מול הערך השמור. סיסמה ישנה שעדיין גלויה מגובבת ונשמרת מיד אחרי התחברות מוצלחת.
const verifyPassword = async (user, password) => {
    if (isBcryptHash(user.password)) {
        return bcrypt.compare(password, user.password);
    }

    if (!safeEqual(user.password, password)) return false;

    const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await UserModel.updatePassword(user.id, hash);
    return true;
};

const signToken = (user) => jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
);

const register = async (req, res) => {
    const username = req.body.username?.toString().trim();
    const password = req.body.password?.toString();

    if (!username || !password) {
        return res.status(400).json({ success: false, message: "חובה למלא שם משתמש וסיסמה" });
    }

    try {
        const existingUser = await UserModel.findByUsername(username);
        if (existingUser) {
            return res.status(409).json({ success: false, message: "שם המשתמש כבר תפוס במערכת" });
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const userId = await UserModel.create(username, passwordHash, DEFAULT_ROLE);
        const token = signToken({ id: userId, role: DEFAULT_ROLE });

        res.status(201).json({
            success: true,
            message: "המשתמש נרשם בהצלחה!",
            token,
            user: { id: userId, username, role: DEFAULT_ROLE, points: 0 }
        });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בהרשמה');
    }
};

const login = async (req, res) => {
    const username = req.body.username?.toString().trim();
    const password = req.body.password?.toString();

    if (!username || !password) {
        return res.status(400).json({ success: false, message: "חובה למלא שם משתמש וסיסמה" });
    }

    try {
        const user = await UserModel.findByUsername(username);

        if (!user || !(await verifyPassword(user, password))) {
            return res.status(401).json({ success: false, message: 'שם משתמש או סיסמה שגויים' });
        }

        res.json({
            success: true,
            message: "התחברת בהצלחה!",
            token: signToken(user),
            user: { id: user.id, username: user.username, role: user.role, points: user.points }
        });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בהתחברות');
    }
};

export default {
    register,
    login
};
