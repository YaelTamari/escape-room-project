// כתובת השרת מוגדרת במקום אחד בלבד.
// ניתן לשנות דרך client/.env (VITE_API_URL), למשל בעת העלאה לאוויר.
export const SERVER_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export const API_URL = `${SERVER_URL}/api`;

// בונה כתובת מלאה לקובץ מדיה (תמונה / שמע).
// - נתיב יחסי כמו "/assets/images/חדר.webp": קובץ מהשרת שלנו. encodeURI מטפל בעברית וברווחים.
// - כתובת מלאה (https://res.cloudinary.com/...): קובץ שהועלה לענן. חוזרת כמו שהיא.
// - blob: / data: (תצוגה מקדימה לפני העלאה): חוזרות כמו שהן.
export const assetUrl = (path) => {
    if (!path) return '';
    if (/^(https?:)?\/\//i.test(path) || /^(blob|data):/i.test(path)) return path;
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return encodeURI(`${SERVER_URL}${normalized}`);
};
