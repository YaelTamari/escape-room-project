import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { BCRYPT_ROUNDS } from '../config/auth.js';

// =====================================================================
// גיבוב סיסמאות
// ---------------------------------------------------------------------
// bcrypt קורא רק את 72 הבתים הראשונים של הסיסמה, והשאר נחתך בשקט (באותיות עבריות זה רק 36 תווים).
// כדי שסיסמה ארוכה (משפט, מנהל סיסמאות) תיבדק במלואה: קודם SHA-256 של כל הסיסמה (44 תווי base64),
// ורק עליו bcrypt. הפורמט החדש מסומן בתחילית "v2$".
// פורמטים ישנים עדיין עובדים: bcrypt רגיל, וסיסמה גלויה ממש-ישנה. אחרי התחברות מוצלחת הם מגובבים מחדש.
// =====================================================================

const V2 = 'v2$';
const prehash = (password) => crypto.createHash('sha256').update(String(password), 'utf8').digest('base64');
const isBcrypt = (value) => typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value);

const safeEqual = (a, b) => {
    const bufA = Buffer.from(String(a));
    const bufB = Buffer.from(String(b));
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

export const hashPassword = async (password) => V2 + await bcrypt.hash(prehash(password), BCRYPT_ROUNDS);

// בודק סיסמה מול הערך השמור. null (משתמש Google בלי סיסמה) תמיד נכשל.
export const checkPassword = async (password, stored) => {
    if (!stored || typeof password !== 'string' || password.length === 0) return false;
    if (stored.startsWith(V2)) return bcrypt.compare(prehash(password), stored.slice(V2.length));
    if (isBcrypt(stored)) return bcrypt.compare(password, stored);
    return safeEqual(stored, password);               // סיסמה גלויה מלפני המעבר ל-bcrypt
};

// האם צריך לגבב מחדש בפורמט החדש (אחרי התחברות מוצלחת)
export const needsRehash = (stored) => !String(stored || '').startsWith(V2);
