// =====================================================================
// כללי מנעול הקודן (שלב 12ב) — פונקציות "טהורות", בלי DB ובלי Express
// =====================================================================

// סטי הסמלים שמותר להשתמש בהם בגלגלות / בחוגה. הדפדפן מקבל רק את שם הסט,
// והשרת בודק שכל סמל בקוד שייך לסט הזה.
export const SYMBOL_SETS = Object.freeze({
    digits: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
    letters: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ', 'ק', 'ר', 'ש', 'ת'],
    symbols: ['moon', 'key', 'eye', 'flame', 'star', 'crown', 'heart', 'bow', 'book', 'skull', 'shield', 'sword']
});

export const LOCK_VARIANTS = ['cylinder', 'compass'];   // מנעול גלילים / חוגת מצפן
export const REVEAL_TYPES = ['text', 'scroll', 'image'];
export const MIN_CODE_LENGTH = 3;
export const MAX_CODE_LENGTH = 6;
export const MAX_REVEAL_TEXT = 4000;

// הגבלת ניסיונות: 10 ניסיונות שגויים בתוך 60 שניות נועלים את המנגנון ל-60 שניות
export const MAX_FAILED_ATTEMPTS = 10;
export const ATTEMPT_WINDOW_SECONDS = 60;
export const LOCKOUT_SECONDS = 60;

/**
 * בודק את הגדרות המנעול שהמפתחת שלחה ומחזיר את מה שנשמר ב-DB:
 *   config (גלוי לדפדפן) ו-secret (קוד ותוכן, נשאר בשרת).
 * מחזיר { error } עם הודעה בעברית אם משהו לא תקין.
 */
export const validateLockInput = (input = {}) => {
    const config = input.config || {};
    const secret = input.secret || {};

    if (!LOCK_VARIANTS.includes(config.variant)) return { error: 'יש לבחור סוג מנעול: גלילים או חוגת מצפן' };
    if (!SYMBOL_SETS[config.symbolSet]) return { error: 'יש לבחור סט סמלים: ספרות, אותיות או סמלים עתיקים' };

    const length = Number(config.length);
    if (!Number.isInteger(length) || length < MIN_CODE_LENGTH || length > MAX_CODE_LENGTH) {
        return { error: `אורך הקוד חייב להיות בין ${MIN_CODE_LENGTH} ל-${MAX_CODE_LENGTH}` };
    }

    const code = Array.isArray(secret.code) ? secret.code.map(String) : [];
    const allowed = SYMBOL_SETS[config.symbolSet];
    if (code.length !== length || !code.every(symbol => allowed.includes(symbol))) {
        return { error: 'הקוד לא תואם לאורך או לסט הסמלים שנבחר' };
    }

    const reveal = secret.reveal || {};
    if (!REVEAL_TYPES.includes(reveal.type)) return { error: 'יש לבחור מה ייפתח: טקסט, מגילה או תמונה' };

    const title = String(reveal.title || '').trim().slice(0, 80);
    const text = String(reveal.text || '').trim();
    if (reveal.type !== 'image' && !text) return { error: 'יש לכתוב את התוכן שייחשף בפתיחת המנעול' };
    if (text.length > MAX_REVEAL_TEXT) return { error: `התוכן ארוך מדי (עד ${MAX_REVEAL_TEXT} תווים)` };

    const assetId = reveal.type === 'image' ? Number(reveal.asset_id) : null;
    if (reveal.type === 'image' && !(Number.isInteger(assetId) && assetId > 0)) {
        return { error: 'יש לבחור תמונה שתיחשף' };
    }

    return {
        config: { variant: config.variant, symbolSet: config.symbolSet, length },
        secret: { code, reveal: { type: reveal.type, title, text, asset_id: assetId } }
    };
};

// השוואת קוד: אותו אורך ואותם סמלים בדיוק, לפי הסדר
export const isCodeCorrect = (attempt, code) =>
    Array.isArray(attempt) &&
    Array.isArray(code) &&
    attempt.length === code.length &&
    attempt.every((symbol, i) => String(symbol) === String(code[i]));

// JSON שמגיע מ-mysql2 יכול להיות אובייקט או מחרוזת (תלוי בגרסה ובהגדרות)
export const parseJson = (value) => {
    if (!value) return null;
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return null; }
};
