// =====================================================================
// כללי הסיסמה בדפדפן: אותם כללים כמו בשרת (server/services/authRules.js), בשביל הבדיקה החיה בטופס.
// ההחלטה הסופית תמיד בשרת.
// המדיניות (V2): אורך הוא מה שקובע. לפחות 12 תווים, כל תו מותר (גם רווחים ועברית), בלי חובת סימנים מיוחדים.
// משפט ארוך שקל לזכור ("גשר ישן מעל נהר שקט") חזק יותר מ-"P@ssw0rd!".
// =====================================================================
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 256;

const COMMON = new Set([
    '123456789012', '1234567890123', '123456123456', '111111111111', '000000000000', 'qwertyuiopas',
    'qwerty123456', 'password1234', 'password12345', 'passwordpassword', 'iloveyou1234', 'abcdefghijkl',
    'abcd12345678', '1q2w3e4r5t6y', 'escaperoom123', 'escapemaster', 'aaaaaaaaaaaa', 'ababababab12'
]);

const onlyDigits = (value) => String(value || '').replace(/\D/g, '');
const length = (pw) => [...pw].length;   // אימוג'י נספר כתו אחד

/**
 * כל כלל עם תווית בעברית ו-ok. personal: { fullName, username, email, phone }
 */
export const passwordChecks = (password = '', personal = {}) => {
    const pw = String(password);
    const lower = pw.toLowerCase();
    const words = [
        ...String(personal.fullName || '').toLowerCase().split(/\s+/),
        String(personal.username || '').toLowerCase(),
        String(personal.email || '').trim().toLowerCase().split('@')[0]
    ].filter(w => w.length >= 3);
    const digits = onlyDigits(personal.phone);
    let phoneRun = false;
    for (let i = 0; digits.length >= 4 && i <= digits.length - 4; i++) {
        if (pw.includes(digits.slice(i, i + 4))) { phoneRun = true; break; }
    }

    return [
        { id: 'length', label: `לפחות ${PASSWORD_MIN} תווים (אפשר משפט עם רווחים)`, ok: length(pw) >= PASSWORD_MIN && pw.length <= PASSWORD_MAX },
        { id: 'common', label: 'לא סיסמה נפוצה או תו אחד שחוזר', ok: pw.length > 0 && !COMMON.has(lower) && !/^(.)\1+$/u.test(pw) },
        { id: 'personal', label: 'בלי השם, שם המשתמש, האימייל או ספרות מהטלפון', ok: pw.length > 0 && !words.some(w => lower.includes(w)) && !phoneRun }
    ];
};

/** ציון 0–4 למד החוזק, ותווית. החוזק עולה עם האורך ועם גיוון התווים */
export const passwordStrength = (password, personal) => {
    const checks = passwordChecks(password, personal);
    if (!password) return { score: 0, label: '', checks, valid: false };
    const valid = checks.every(c => c.ok);
    const variety = [/\p{Ll}|\p{Lo}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter(re => re.test(password)).length;
    const len = length(password);
    let score;
    if (!valid) score = len >= 8 ? 2 : 1;
    else if (len >= 20 || (len >= 16 && variety >= 3)) score = 4;
    else score = 3;
    return { score, label: ['', 'חלשה', 'עוד קצת', 'חזקה', 'חזקה מאוד'][score], checks, valid };
};

export const isValidEmail = (email) => /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(String(email || '').trim());
export const isValidPhone = (phone) => /^\+?\d{9,15}$/.test(String(phone || '').replace(/[\s\-().]/g, ''));
export const isValidUsername = (username) => /^[\p{L}\d_.-]{3,30}$/u.test(String(username || '').trim());
