// =====================================================================
// טיפול מרכזי בשגיאות שלא נתפסו בבקרים (Express 5 מעביר לכאן גם שגיאות מפונקציות async)
// ---------------------------------------------------------------------
// שגיאת לקוח צפויה (4xx: JSON שבור, גוף גדול מדי, בקשה לא תקינה) היא לא "קריסה":
// הלקוח מקבל הודעה ברורה בעברית, וביומן השרת נרשמת שורה אחת קצרה, בלי stack trace.
// רק שגיאה אמיתית של השרת (5xx) נרשמת במלואה, כדי שיהיה אפשר לתקן אותה.
// =====================================================================
import { sendServerError } from '../utils/httpErrors.js';

// הודעות בעברית לשגיאות 4xx נפוצות שמגיעות מ-Express / body-parser
const CLIENT_MESSAGES = {
    'entity.parse.failed': 'גוף הבקשה אינו JSON תקין',
    'entity.too.large': 'הבקשה גדולה מדי',
    'request.aborted': 'הבקשה בוטלה באמצע',
    'encoding.unsupported': 'קידוד הבקשה לא נתמך'
};

/** 404: כתובת שלא קיימת בשרת (שגיאת לקוח רגילה, בלי רישום ביומן) */
export const notFound = (req, res) => {
    res.status(404).json({
        success: false,
        message: `אופס! הכתובת שחיפשת לא קיימת בשרת: ${req.originalUrl}`,
        hint: 'בדקו שוב את ה-URL או את סוג הבקשה (GET/POST)'
    });
};

/** חייב להיות אחרון, ועם 4 פרמטרים, כדי ש-Express יזהה אותו כמטפל שגיאות */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
    const status = Number(err.status || err.statusCode);
    if (status >= 400 && status < 500) {
        console.warn(`[${new Date().toISOString()}] ${status} ${req.method} ${req.originalUrl}: ${err.type || err.message}`);
        return res.status(status).json({ success: false, message: CLIENT_MESSAGES[err.type] || 'הבקשה אינה תקינה' });
    }
    sendServerError(res, err);
};
