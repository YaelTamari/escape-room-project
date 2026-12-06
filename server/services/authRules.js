// =====================================================================
// כללי הרשמה ופרופיל — פונקציות "טהורות" (בלי DB ובלי Express)
// ---------------------------------------------------------------------
// אותם כללים בדיוק נמצאים גם בדפדפן (client/src/utils/passwordRules.js) בשביל מד החוזק החי,
// אבל ההחלטה הסופית תמיד כאן, בשרת.
// =====================================================================

export const PASSWORD_MIN = 9;
const NAME_RE = /^[\p{L}][\p{L}\s'".-]{1,79}$/u;          // שם מלא: אותיות (כל שפה), רווחים ומקף/גרש
const USERNAME_RE = /^[\p{L}\d_.-]{3,30}$/u;              // שם משתמש: 3–30, בלי רווחים
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

export const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

/** טלפון: מסירים רווחים, מקפים וסוגריים. נשאר + אופציונלי ו-9 עד 15 ספרות */
export const normalizePhone = (value) => String(value || '').replace(/[\s\-().]/g, '');
export const isValidPhone = (phone) => /^\+?\d{9,15}$/.test(phone);
export const isValidEmail = (email) => email.length <= 160 && EMAIL_RE.test(email);
export const isValidFullName = (name) => NAME_RE.test(String(name || '').trim());
export const isValidUsername = (username) => USERNAME_RE.test(String(username || '').trim());

/**
 * בדיקת סיסמה קפדנית. מחזירה רשימת כללים שלא מתקיימים (ריקה = תקינה).
 * personal: { fullName, username, email, phone } — הסיסמה לא יכולה להכיל אותם
 */
export const passwordProblems = (password = '', personal = {}) => {
    const problems = [];
    const pw = String(password);
    const lower = pw.toLowerCase();
    if (pw.length < PASSWORD_MIN) problems.push(`לפחות ${PASSWORD_MIN} תווים`);
    if (!/[A-Z]/.test(pw)) problems.push('אות גדולה באנגלית');
    if (!/[a-z]/.test(pw)) problems.push('אות קטנה באנגלית');
    if (!/\d/.test(pw)) problems.push('ספרה');
    if (!/[^A-Za-z0-9]/.test(pw)) problems.push('תו מיוחד (כמו ! או #)');
    if (/\s/.test(pw)) problems.push('בלי רווחים');

    // פרטים אישיים: כל חלק של 3 תווים ומעלה מהשם, משם המשתמש ומהאימייל
    const words = [
        ...String(personal.fullName || '').toLowerCase().split(/\s+/),
        String(personal.username || '').toLowerCase(),
        normalizeEmail(personal.email).split('@')[0]
    ].filter(w => w.length >= 3);
    if (words.some(w => lower.includes(w))) problems.push('בלי השם, שם המשתמש או האימייל');

    // טלפון: אסור רצף של 4 ספרות ומעלה מתוך מספר הטלפון
    const digits = normalizePhone(personal.phone).replace(/\D/g, '');
    for (let i = 0; digits.length >= 4 && i <= digits.length - 4; i++) {
        if (pw.includes(digits.slice(i, i + 4))) {
            problems.push('בלי רצף ספרות ממספר הטלפון');
            break;
        }
    }
    return problems;
};

/**
 * בדיקת פרטי הרשמה / עדכון פרופיל. מחזיר { data } מנורמל, או { error } בעברית.
 * partial = true: בעדכון פרופיל לא חייבים את שם המשתמש ואת הסיסמה
 */
export const validateProfileInput = (body = {}, { requireUsername = true } = {}) => {
    const fullName = String(body.full_name || '').trim().replace(/\s+/g, ' ');
    const username = String(body.username || '').trim();
    const email = normalizeEmail(body.email);
    const phone = normalizePhone(body.phone);

    if (!isValidFullName(fullName)) return { error: 'יש לכתוב שם מלא (אותיות בלבד, 2–80 תווים)' };
    if (requireUsername && !isValidUsername(username)) return { error: 'שם המשתמש צריך 3–30 תווים: אותיות, ספרות, נקודה, מקף או קו תחתון' };
    if (!isValidEmail(email)) return { error: 'כתובת האימייל אינה תקינה' };
    if (!isValidPhone(phone)) return { error: 'מספר הטלפון אינו תקין (9–15 ספרות)' };
    return { data: { fullName, username, email, phone } };
};
