// כתובת השרת מוגדרת במקום אחד בלבד.
// ניתן לשנות דרך client/.env (VITE_API_URL), למשל בעת העלאה לאוויר.
export const SERVER_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export const API_URL = `${SERVER_URL}/api`;

// בונה כתובת מלאה לקובץ מדיה מהשרת (תמונה / שמע) מתוך נתיב יחסי כמו "/assets/images/חדר.webp".
// encodeURI מטפל בעברית וברווחים בשמות הקבצים.
export const assetUrl = (path) => {
    if (!path) return '';
    if (/^https?:\/\//.test(path)) return path;
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return encodeURI(`${SERVER_URL}${normalized}`);
};
