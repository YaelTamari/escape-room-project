import crypto from 'crypto';
import UserModel from '../models/userModel.js';
import SessionModel from '../models/sessionModel.js';
import PasswordResetModel, { resetTokenState } from '../models/passwordResetModel.js';
import { RESET_TOKEN_TTL_SECONDS } from '../config/auth.js';
import { sendServerError } from '../utils/httpErrors.js';
import { withTransaction } from '../utils/withTransaction.js';
import {
    validateProfileInput, passwordProblems, passwordMessage, normalizeEmail, isValidEmail, PASSWORD_MAX
} from '../services/authRules.js';
import { hashPassword, checkPassword, needsRehash } from '../services/passwordHash.js';
import {
    startSession, rotateSession, endSession, clearRefreshCookie, signAccessToken, hashToken, readRefreshCookie
} from '../services/sessionService.js';
import { googleVerifier } from '../services/googleAuth.js';
import { emailService } from '../services/email/emailService.js';
import { buildResetPasswordEmail } from '../services/email/resetPasswordEmail.js';

// כל מי שנרשם דרך האתר (או דרך Google) הוא שחקן. התפקיד לעולם לא נלקח מהלקוח.
// מנהלים מוגדרים רק ב-DB (users.role = 'developer'), והשרת מזהה אותם בהתחברות.
const DEFAULT_ROLE = 'player';
const MAX_RESET_EMAILS_PER_HOUR = 3;

// Express 5: בלי גוף JSON, req.body הוא undefined
const bodyOf = (req) => (req.body && typeof req.body === 'object' ? req.body : {});
const str = (value) => (typeof value === 'string' ? value : value == null ? '' : String(value));
const wantsRemember = (body) => body.remember === true || body.remember === 'true';

// מה שהלקוח מקבל על המשתמש (בלי סיסמה). השדות הקיימים נשארים, והחדשים מתווספים
const publicUser = (u) => ({
    id: u.id, username: u.username, role: u.role, points: u.points ?? 0,
    full_name: u.full_name || null, email: u.email || null, phone: u.phone || null,
    has_password: u.has_password === undefined ? !!u.password : !!Number(u.has_password),
    google_linked: u.google_linked === undefined ? !!u.google_sub : !!Number(u.google_linked)
});

// תשובת התחברות אחידה. token נשאר כשם נוסף ל-accessToken (תאימות לגרסה קודמת של האתר)
const sessionResponse = (user, accessToken, message) => ({
    success: true, message, accessToken, token: accessToken, user: publicUser(user)
});

// כתובת האתר (לקישור במייל ולתמונת הלוגו בו)
const appBaseUrl = () => (
    process.env.APP_BASE_URL
    || (process.env.CLIENT_ORIGIN || '').split(',')[0].trim()
    || 'http://localhost:5173'
).replace(/\/+$/, '');


// ---------------------------------------------------------------------
// POST /api/auth/register: שם מלא, שם משתמש, אימייל ייחודי, טלפון, סיסמה + אימות, ו"זכור אותי"
// ---------------------------------------------------------------------
const register = async (req, res) => {
    const body = bodyOf(req);
    const checked = validateProfileInput(body);
    if (checked.error) return res.status(400).json({ success: false, field: checked.field, message: checked.error });
    const { fullName, username, email, phone } = checked.data;
    const password = str(body.password);
    const confirm = str(body.confirm_password);

    if (!password) return res.status(400).json({ success: false, field: 'password', message: 'יש להזין סיסמה.' });
    const problems = passwordProblems(password, { fullName, username, email, phone });
    if (problems.length) return res.status(400).json({ success: false, field: 'password', message: passwordMessage(problems), problems });
    if (confirm !== password) return res.status(400).json({ success: false, field: 'confirm_password', message: 'הסיסמאות אינן תואמות.' });

    try {
        if (await UserModel.findByUsername(username)) {
            return res.status(409).json({ success: false, field: 'username', message: 'שם המשתמש כבר תפוס.' });
        }
        if (await UserModel.emailTaken(email)) {
            return res.status(409).json({ success: false, field: 'email', message: 'כתובת האימייל כבר קיימת במערכת.' });
        }

        const userId = await UserModel.create(username, await hashPassword(password), DEFAULT_ROLE, { fullName, email, phone });
        const user = { id: userId, username, role: DEFAULT_ROLE, points: 0, full_name: fullName, email, phone, has_password: 1, google_linked: 0 };
        const accessToken = await startSession(req, res, user, { remember: wantsRemember(body) });
        res.status(201).json(sessionResponse(user, accessToken, 'המשתמש נרשם בהצלחה!'));
    } catch (err) {
        // מרוץ נדיר: שני נרשמים עם אותו שם או אימייל באותו רגע. האינדקס הייחודי ב-DB תופס את זה
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'שם המשתמש או האימייל כבר רשומים.' });
        sendServerError(res, err, 'שגיאה בהרשמה');
    }
};


// ---------------------------------------------------------------------
// POST /api/auth/login: שם משתמש או אימייל + סיסמה, ו"זכור אותי"
// ---------------------------------------------------------------------
const login = async (req, res) => {
    const body = bodyOf(req);
    const identifier = str(body.identifier ?? body.username).trim();
    const password = str(body.password);

    if (!identifier || !password) {
        return res.status(400).json({ success: false, message: 'יש להזין שם משתמש או אימייל, וסיסמה.' });
    }
    if (password.length > PASSWORD_MAX) return res.status(401).json({ success: false, message: 'הפרטים שהוזנו שגויים.' });

    try {
        const user = identifier.includes('@')
            ? await UserModel.findByEmail(normalizeEmail(identifier))
            : await UserModel.findByUsername(identifier);

        if (!user || !(await checkPassword(password, user.password))) {
            return res.status(401).json({ success: false, message: 'הפרטים שהוזנו שגויים.' });
        }

        // סיסמה בפורמט ישן (גלויה או bcrypt בלי SHA-256): מגובבת מחדש עכשיו, כשהיא ידועה
        if (needsRehash(user.password)) await UserModel.updatePassword(user.id, await hashPassword(password));

        const accessToken = await startSession(req, res, user, { remember: wantsRemember(body) });
        res.json(sessionResponse(user, accessToken, 'התחברת בהצלחה!'));
    } catch (err) {
        sendServerError(res, err, 'שגיאה בהתחברות');
    }
};


// ---------------------------------------------------------------------
// POST /api/auth/refresh: מחליף את ה-refresh token שבעוגייה ומחזיר טוקן גישה חדש + המשתמש
// ---------------------------------------------------------------------
const REFRESH_MESSAGES = {
    missing: 'אין חיבור שמור. יש להתחבר.',
    stale: 'החיבור התחדש בלשונית אחרת. נסו שוב.',
    reused: 'החיבור נחסם מטעמי אבטחה. יש להתחבר מחדש.'
};

const refresh = async (req, res) => {
    try {
        const result = await rotateSession(req, res);
        if (result.error) {
            // 'stale': לשונית אחרת כבר קיבלה עוגייה חדשה. לא מוחקים אותה
            if (result.error !== 'stale') clearRefreshCookie(req, res);
            return res.status(401).json({
                success: false, code: result.error,
                message: REFRESH_MESSAGES[result.error] || 'החיבור פג. יש להתחבר מחדש.'
            });
        }

        const user = await UserModel.findProfileById(result.userId);
        if (!user) {
            clearRefreshCookie(req, res);
            return res.status(401).json({ success: false, code: 'invalid', message: 'המשתמש לא קיים יותר.' });
        }
        res.json(sessionResponse(user, signAccessToken(user), 'החיבור חודש'));
    } catch (err) {
        sendServerError(res, err, 'שגיאה בחידוש החיבור');
    }
};


// POST /api/auth/logout: מבטל את החיבור של המכשיר הזה (גם בשרת, לא רק בדפדפן)
const logout = async (req, res) => {
    try {
        await endSession(req, res);
        res.json({ success: true, message: 'התנתקת בהצלחה.' });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בהתנתקות');
    }
};


// ---------------------------------------------------------------------
// התחברות עם Google
// ---------------------------------------------------------------------
// בדיקת הטוקן של Google. מחזיר { identity } או { status, body } לשגיאה
const verifyGoogleCredential = async (credential) => {
    if (!credential || typeof credential !== 'string' || credential.length > 4096) {
        return { status: 400, body: { success: false, message: 'חסר אישור מ-Google. נסו שוב.' } };
    }
    try {
        const identity = await googleVerifier.verify(credential);
        if (!identity.sub || !identity.email || !identity.emailVerified) {
            return { status: 401, body: { success: false, message: 'האימייל בחשבון Google לא מאומת, ולכן אי אפשר להתחבר איתו.' } };
        }
        return { identity: { ...identity, email: normalizeEmail(identity.email) } };
    } catch (err) {
        if (err?.code === 'GOOGLE_NOT_CONFIGURED') {
            return { status: 503, body: { success: false, message: 'ההתחברות עם Google עדיין לא הוגדרה באתר.' } };
        }
        return { status: 401, body: { success: false, message: 'ההתחברות עם Google נכשלה. נסו שוב.' } };
    }
};

// שם משתמש פנוי מתוך האימייל (למשתמש חדש מ-Google): אותיות, ספרות, נקודה, מקף וקו תחתון
const usernameFromEmail = async (email) => {
    let base = email.split('@')[0].replace(/[^\p{L}\d_.-]/gu, '').slice(0, 24);
    if (base.length < 3) base = `player${base}`;
    for (let i = 0; i < 20; i++) {
        const candidate = i === 0 ? base : `${base}${crypto.randomInt(100, 9999)}`;
        if (!(await UserModel.usernameTaken(candidate))) return candidate;
    }
    return `player${crypto.randomInt(100000, 999999)}`;
};

const cleanFullName = (name) => {
    const value = str(name).trim().replace(/\s+/g, ' ');
    return /^[\p{L}][\p{L}\s'".-]{1,79}$/u.test(value) ? value : null;
};

// POST /api/auth/google: { credential, remember }
const googleLogin = async (req, res) => {
    const body = bodyOf(req);
    const checked = await verifyGoogleCredential(body.credential);
    if (!checked.identity) return res.status(checked.status).json(checked.body);
    const { sub, email, name } = checked.identity;

    try {
        // 1. כבר חיבר את Google בעבר: נכנס
        let user = await UserModel.findByGoogleSub(sub);
        let status = 200;

        if (!user) {
            // 2. יש חשבון עם האימייל הזה: לא מחברים אוטומטית. אחרת מי שפתח חשבון עם האימייל של מישהו אחר
            //    (אנחנו לא מאמתים אימייל בהרשמה) היה מקבל גישה לחשבון Google שלו. החיבור נעשה מ"האזור שלי".
            if (await UserModel.findByEmail(email)) {
                return res.status(409).json({
                    success: false, code: 'GOOGLE_LINK_REQUIRED',
                    message: 'כבר קיים חשבון עם האימייל הזה. התחברו עם הסיסמה, ואז חברו את Google ב"האזור שלי".'
                });
            }
            // 3. חדש: שחקן בלי סיסמה, עם האימייל המאומת של Google
            const username = await usernameFromEmail(email);
            const id = await UserModel.createFromGoogle({ username, fullName: cleanFullName(name), email, googleSub: sub, role: DEFAULT_ROLE });
            user = await UserModel.findById(id);
            status = 201;
        }

        const accessToken = await startSession(req, res, user, { remember: wantsRemember(body) });
        res.status(status).json(sessionResponse(user, accessToken, status === 201 ? 'ברוכים הבאים! החשבון נוצר.' : 'התחברת בהצלחה!'));
    } catch (err) {
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'החשבון כבר קיים. נסו להתחבר שוב.' });
        sendServerError(res, err, 'שגיאה בהתחברות עם Google');
    }
};

// POST /api/auth/google/link: משתמש מחובר מחבר את חשבון Google שלו (מ"האזור שלי")
const googleLink = async (req, res) => {
    const checked = await verifyGoogleCredential(bodyOf(req).credential);
    if (!checked.identity) return res.status(checked.status).json(checked.body);
    const { sub } = checked.identity;

    try {
        const owner = await UserModel.findByGoogleSub(sub);
        if (owner && owner.id !== req.user.id) {
            return res.status(409).json({ success: false, message: 'חשבון Google הזה כבר מחובר למשתמש אחר.' });
        }
        const me = await UserModel.findById(req.user.id);
        if (me.google_sub && me.google_sub !== sub) {
            return res.status(409).json({ success: false, message: 'כבר מחובר לחשבון שלך חשבון Google אחר.' });
        }
        await UserModel.linkGoogle(req.user.id, sub);
        const user = await UserModel.findProfileById(req.user.id);
        res.json({ success: true, message: 'חשבון Google חובר. מעכשיו אפשר להתחבר גם איתו.', user: publicUser(user) });
    } catch (err) {
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'חשבון Google הזה כבר מחובר למשתמש אחר.' });
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// איפוס סיסמה במייל
// ---------------------------------------------------------------------
const GENERIC_RESET_REPLY = 'אם הכתובת רשומה אצלנו, נשלח אליה קישור לאיפוס הסיסמה. הקישור תקף ל-60 דקות.';

// השליחה עצמה, אחרי שהתשובה כבר יצאה: כך זמן התגובה זהה, בין אם האימייל רשום ובין אם לא
const sendResetEmail = async (email) => {
    const user = await UserModel.findByEmail(email);
    if (!user) return;
    if (await PasswordResetModel.countRecent(user.id) >= MAX_RESET_EMAILS_PER_HOUR) return;

    const token = crypto.randomBytes(32).toString('base64url');
    await PasswordResetModel.createReplacingOld(user.id, hashToken(token), RESET_TOKEN_TTL_SECONDS);

    const base = appBaseUrl();
    const message = buildResetPasswordEmail({
        name: user.full_name || user.username,
        link: `${base}/reset-password?token=${token}`,
        logoUrl: `${base}/icons/icon-192.png`,
        minutes: Math.round(RESET_TOKEN_TTL_SECONDS / 60)
    });
    await emailService.send({ to: user.email, ...message });
};

// POST /api/auth/forgot-password: { email }. תמיד אותה תשובה, כדי לא לחשוף מי רשום
const forgotPassword = async (req, res) => {
    const email = normalizeEmail(bodyOf(req).email);
    if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, field: 'email', message: 'יש להזין כתובת אימייל תקינה.' });
    }
    res.json({ success: true, message: GENERIC_RESET_REPLY });

    // ביומן נרשמת רק השגיאה, בלי האימייל ובלי הקישור
    sendResetEmail(email).catch((err) => console.error('[reset] שליחת מייל האיפוס נכשלה:', err?.message || err));
};

const RESET_STATE_MESSAGES = {
    expired: 'תוקף הקישור פג. אפשר לבקש קישור חדש.',
    used: 'כבר השתמשו בקישור הזה. אפשר לבקש קישור חדש.',
    invalid: 'הקישור לא תקין. אפשר לבקש קישור חדש.'
};

const readResetToken = (body) => {
    const token = str(body.token).trim();
    return /^[A-Za-z0-9_-]{20,200}$/.test(token) ? token : null;
};

// POST /api/auth/reset-password/check: { token } → האם הקישור עדיין תקף (לפני שמציגים את הטופס)
const checkResetToken = async (req, res) => {
    const token = readResetToken(bodyOf(req));
    try {
        const state = token ? resetTokenState(await PasswordResetModel.find(hashToken(token))) : 'invalid';
        res.json({ success: true, valid: state === 'valid', state, message: RESET_STATE_MESSAGES[state] || null });
    } catch (err) {
        sendServerError(res, err);
    }
};

// POST /api/auth/reset-password: { token, password, confirm_password }
const resetPassword = async (req, res) => {
    const body = bodyOf(req);
    const token = readResetToken(body);
    const password = str(body.password);
    if (!token) return res.status(400).json({ success: false, state: 'invalid', message: RESET_STATE_MESSAGES.invalid });
    if (str(body.confirm_password) !== password) {
        return res.status(400).json({ success: false, field: 'confirm_password', message: 'הסיסמאות אינן תואמות.' });
    }

    try {
        const outcome = await withTransaction(async (conn) => {
            const row = await PasswordResetModel.find(hashToken(token), conn, { lock: true });
            const state = resetTokenState(row);
            if (state !== 'valid') return { status: 400, body: { success: false, state, message: RESET_STATE_MESSAGES[state] } };

            const user = await UserModel.findById(row.user_id, conn);
            const problems = passwordProblems(password, { fullName: user.full_name, username: user.username, email: user.email, phone: user.phone });
            if (problems.length) return { status: 400, body: { success: false, field: 'password', message: passwordMessage(problems), problems } };

            await UserModel.setNewPassword(user.id, await hashPassword(password), conn);   // bcrypt בתוך הנעילה: רק כשהקישור תקף
            await PasswordResetModel.markUsed(conn, row.id);
            await PasswordResetModel.invalidateAllForUser(conn, user.id);
            await SessionModel.revokeAllForUser(user.id, conn);      // כל המכשירים מתנתקים
            return { status: 200, body: { success: true, message: 'הסיסמה עודכנה. אפשר להתחבר עם הסיסמה החדשה.' } };
        });
        if (outcome.status === 200) clearRefreshCookie(req, res);
        res.status(outcome.status).json(outcome.body);
    } catch (err) {
        sendServerError(res, err, 'שגיאה באיפוס הסיסמה');
    }
};


// ---------------------------------------------------------------------
// "האזור שלי"
// ---------------------------------------------------------------------
// GET /api/auth/me
const getProfile = async (req, res) => {
    try {
        const user = await UserModel.findProfileById(req.user.id);
        res.json({ success: true, user: publicUser(user) });
    } catch (err) {
        sendServerError(res, err);
    }
};

// PUT /api/auth/me: עדכון שם מלא, אימייל וטלפון (שם המשתמש והתפקיד לא משתנים כאן)
const updateProfile = async (req, res) => {
    const checked = validateProfileInput(bodyOf(req), { requireUsername: false });
    if (checked.error) return res.status(400).json({ success: false, field: checked.field, message: checked.error });
    const { fullName, email, phone } = checked.data;

    try {
        if (await UserModel.emailTaken(email, req.user.id)) {
            return res.status(409).json({ success: false, field: 'email', message: 'כתובת האימייל כבר קיימת במערכת.' });
        }
        await UserModel.updateProfile(req.user.id, { fullName, email, phone });
        const user = await UserModel.findProfileById(req.user.id);
        res.json({ success: true, message: 'הפרטים עודכנו', user: publicUser(user) });
    } catch (err) {
        if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'כתובת האימייל כבר קיימת במערכת.' });
        sendServerError(res, err);
    }
};

// PUT /api/auth/me/password: הסיסמה הנוכחית + סיסמה חדשה.
// אחרי ההחלפה כל החיבורים האחרים מתנתקים, והמכשיר הזה מקבל חיבור חדש.
const changePassword = async (req, res) => {
    const body = bodyOf(req);
    const current = str(body.current_password);
    const next = str(body.new_password);
    if (str(body.confirm_password) !== next) {
        return res.status(400).json({ success: false, field: 'confirm_password', message: 'הסיסמאות אינן תואמות.' });
    }

    try {
        const user = await UserModel.findById(req.user.id);
        if (!user.password) {
            return res.status(400).json({ success: false, message: 'לחשבון אין עדיין סיסמה (נרשמת עם Google). אפשר להגדיר אחת דרך "שכחתי סיסמה".' });
        }
        if (!(await checkPassword(current, user.password))) {
            return res.status(400).json({ success: false, field: 'current_password', message: 'הסיסמה הנוכחית שגויה.' });
        }
        const problems = passwordProblems(next, { fullName: user.full_name, username: user.username, email: user.email, phone: user.phone });
        if (problems.length) return res.status(400).json({ success: false, field: 'new_password', message: passwordMessage(problems), problems });
        if (next === current) return res.status(400).json({ success: false, field: 'new_password', message: 'הסיסמה החדשה זהה לנוכחית.' });

        // "זכור אותי" של המכשיר הזה נשמר גם בחיבור החדש
        const currentToken = readRefreshCookie(req);
        const remember = currentToken
            ? await withTransaction(async (conn) => !!(await SessionModel.findByHashForUpdate(conn, hashToken(currentToken)))?.remember)
            : false;

        const newHash = await hashPassword(next);
        const changedAt = await withTransaction(async (conn) => {
            const at = await UserModel.setNewPassword(user.id, newHash, conn);
            await SessionModel.revokeAllForUser(user.id, conn);
            await PasswordResetModel.invalidateAllForUser(conn, user.id);
            return at;
        });

        const accessToken = await startSession(req, res, { ...user, password_changed_at: changedAt }, { remember });
        res.json({ success: true, message: 'הסיסמה הוחלפה. שאר המכשירים נותקו.', accessToken, token: accessToken });
    } catch (err) {
        sendServerError(res, err);
    }
};

export default {
    register,
    login,
    refresh,
    logout,
    googleLogin,
    googleLink,
    forgotPassword,
    checkResetToken,
    resetPassword,
    getProfile,
    updateProfile,
    changePassword
};
