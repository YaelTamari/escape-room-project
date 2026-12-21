// =====================================================================
// כללי הסיסמה בדפדפן — אותם כללים כמו בשרת (server/services/authRules.js), בשביל מד החוזק החי.
// ההחלטה הסופית תמיד בשרת.
// =====================================================================
export const PASSWORD_MIN = 9;

const onlyDigits = (value) => String(value || '').replace(/\D/g, '');

/**
 * כל כלל עם תווית בעברית ו-ok. personal: { fullName, username, email, phone }
 * (כלל "בלי פרטים אישיים" מוצג רק כשיש משהו לבדוק מולו)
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
        { id: 'length', label: `לפחות ${PASSWORD_MIN} תווים`, ok: pw.length >= PASSWORD_MIN },
        { id: 'upper', label: 'אות גדולה באנגלית', ok: /[A-Z]/.test(pw) },
        { id: 'lower', label: 'אות קטנה באנגלית', ok: /[a-z]/.test(pw) },
        { id: 'digit', label: 'ספרה', ok: /\d/.test(pw) },
        { id: 'special', label: 'תו מיוחד (! # $ ...)', ok: /[^A-Za-z0-9]/.test(pw) && !/\s/.test(pw) },
        { id: 'personal', label: 'בלי שם, אימייל או ספרות מהטלפון', ok: pw.length > 0 && !words.some(w => lower.includes(w)) && !phoneRun }
    ];
};

/** ציון 0–4 למד החוזק, ותווית */
export const passwordStrength = (password, personal) => {
    const checks = passwordChecks(password, personal);
    const passed = checks.filter(c => c.ok).length;
    if (!password) return { score: 0, label: '', checks, valid: false };
    const valid = passed === checks.length;
    const score = valid ? (password.length >= 14 ? 4 : 3) : passed >= 4 ? 2 : 1;
    return { score, label: ['', 'חלשה', 'בינונית', 'חזקה', 'חזקה מאוד'][score], checks, valid };
};

export const isValidEmail = (email) => /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(String(email || '').trim());
export const isValidPhone = (phone) => /^\+?\d{9,15}$/.test(String(phone || '').replace(/[\s\-().]/g, ''));
