import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import UserModel from '../models/userModel.js';
import JWT_SECRET, { JWT_EXPIRES_IN, BCRYPT_ROUNDS } from '../config/auth.js';
import { sendServerError } from '../utils/httpErrors.js';
import { validateProfileInput, passwordProblems, normalizeEmail } from '../services/authRules.js';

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

// מה שהלקוח מקבל על המשתמש (בלי סיסמה). השדות הקיימים נשארים, והחדשים מתווספים
const publicUser = (u) => ({
    id: u.id, username: u.username, role: u.role, points: u.points ?? 0,
    full_name: u.full_name || null, email: u.email || null, phone: u.phone || null
});

const passwordError = (problems) => `הסיסמה חייבת לכלול: ${problems.join(', ')}`;

// POST /api/auth/register — שם מלא, שם משתמש, אימייל ייחודי, טלפון, וסיסמה קפדנית (+ אימות סיסמה)
const register = async (req, res) => {
    const checked = validateProfileInput(req.body);
    if (checked.error) return res.status(400).json({ success: false, message: checked.error });
    const { fullName, username, email, phone } = checked.data;
    const password = req.body.password?.toString() || '';

    if (req.body.confirm_password !== undefined && req.body.confirm_password !== password) {
        return res.status(400).json({ success: false, message: 'הסיסמה והאימות שלה לא זהים' });
    }
    const problems = passwordProblems(password, { fullName, username, email, phone });
    if (problems.length) return res.status(400).json({ success: false, message: passwordError(problems), problems });

    try {
        if (await UserModel.findByUsername(username)) {
            return res.status(409).json({ success: false, field: 'username', message: 'שם המשתמש כבר תפוס במערכת' });
        }
        if (await UserModel.emailTaken(email)) {
            return res.status(409).json({ success: false, field: 'email', message: 'האימייל כבר רשום במערכת' });
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const userId = await UserModel.create(username, passwordHash, DEFAULT_ROLE, { fullName, email, phone });
        const token = signToken({ id: userId, role: DEFAULT_ROLE });

        res.status(201).json({
            success: true,
            message: 'המשתמש נרשם בהצלחה!',
            token,
            user: publicUser({ id: userId, username, role: DEFAULT_ROLE, points: 0, full_name: fullName, email, phone })
        });
    } catch (err) {
        // מרוץ נדיר: שני נרשמים עם אותו אימייל באותו רגע. האינדקס הייחודי ב-DB תופס את זה
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'שם המשתמש או האימייל כבר רשומים' });
        sendServerError(res, err, 'שגיאה בהרשמה');
    }
};

// POST /api/auth/login — שם משתמש או אימייל (בשדה username או identifier) + סיסמה
const login = async (req, res) => {
    const identifier = (req.body.identifier ?? req.body.username)?.toString().trim();
    const password = req.body.password?.toString();

    if (!identifier || !password) {
        return res.status(400).json({ success: false, message: 'חובה למלא שם משתמש או אימייל, וסיסמה' });
    }

    try {
        const user = identifier.includes('@')
            ? await UserModel.findByEmail(normalizeEmail(identifier))
            : await UserModel.findByUsername(identifier);

        if (!user || !(await verifyPassword(user, password))) {
            return res.status(401).json({ success: false, message: 'הפרטים שהוזנו שגויים' });
        }

        res.json({
            success: true,
            message: 'התחברת בהצלחה!',
            token: signToken(user),
            user: publicUser(user)
        });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בהתחברות');
    }
};

// GET /api/auth/me — הפרופיל של המשתמש המחובר ("האזור שלי")
const getProfile = async (req, res) => {
    try {
        const user = await UserModel.findProfileById(req.user.id);
        res.json({ success: true, user: publicUser(user) });
    } catch (err) {
        sendServerError(res, err);
    }
};

// PUT /api/auth/me — עדכון שם מלא, אימייל וטלפון (שם המשתמש והתפקיד לא משתנים כאן)
const updateProfile = async (req, res) => {
    const checked = validateProfileInput(req.body, { requireUsername: false });
    if (checked.error) return res.status(400).json({ success: false, message: checked.error });
    const { fullName, email, phone } = checked.data;

    try {
        if (await UserModel.emailTaken(email, req.user.id)) {
            return res.status(409).json({ success: false, field: 'email', message: 'האימייל כבר רשום למשתמש אחר' });
        }
        await UserModel.updateProfile(req.user.id, { fullName, email, phone });
        const user = await UserModel.findProfileById(req.user.id);
        res.json({ success: true, message: 'הפרטים עודכנו', user: publicUser(user) });
    } catch (err) {
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'האימייל כבר רשום למשתמש אחר' });
        sendServerError(res, err);
    }
};

// PUT /api/auth/me/password — החלפת סיסמה: הסיסמה הנוכחית + סיסמה חדשה לפי אותם כללים
const changePassword = async (req, res) => {
    const current = req.body.current_password?.toString() || '';
    const next = req.body.new_password?.toString() || '';
    if (req.body.confirm_password !== undefined && req.body.confirm_password !== next) {
        return res.status(400).json({ success: false, message: 'הסיסמה החדשה והאימות שלה לא זהים' });
    }

    try {
        const user = await UserModel.findByUsername(req.user.username);
        if (!user || !(await verifyPassword(user, current))) {
            return res.status(400).json({ success: false, field: 'current_password', message: 'הסיסמה הנוכחית שגויה' });
        }
        const problems = passwordProblems(next, { fullName: user.full_name, username: user.username, email: user.email, phone: user.phone });
        if (problems.length) return res.status(400).json({ success: false, message: passwordError(problems), problems });
        if (await bcrypt.compare(next, user.password)) {
            return res.status(400).json({ success: false, message: 'הסיסמה החדשה זהה לנוכחית' });
        }
        await UserModel.updatePassword(user.id, await bcrypt.hash(next, BCRYPT_ROUNDS));
        res.json({ success: true, message: 'הסיסמה הוחלפה' });
    } catch (err) {
        sendServerError(res, err);
    }
};

export default {
    register,
    login,
    getProfile,
    updateProfile,
    changePassword
};
