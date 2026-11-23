import dotenv from 'dotenv';

dotenv.config({ quiet: true });

// המפתח לחתימת טוקנים נקרא רק מ-.env ולעולם לא נכתב בקוד.
// אם הוא חסר, השרת לא יעלה, כדי שלא נרוץ בטעות עם מפתח ריק או צפוי.
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET חסר או קצר מדי בקובץ server/.env (נדרשים לפחות 32 תווים)');
}

export const JWT_EXPIRES_IN = '5h';
export const BCRYPT_ROUNDS = 10;

export default JWT_SECRET;
