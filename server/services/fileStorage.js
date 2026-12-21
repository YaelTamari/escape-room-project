// איפה נשמרים קבצים שמנהלים מעלים (רקעים, מפות, תמונות לחלונות, שמע והקלטות).
//
// בענן (Render וכו') הדיסק של השרת זמני: בכל עדכון או "השכמה" משינה הוא נמחק.
// לכן, אם מוגדרים משתני Cloudinary ב-.env, הקבצים נשמרים ב-Cloudinary, וב-DB נשמרת כתובת https מלאה.
// בלי המשתנים (פיתוח מקומי) הכול נשאר כמו קודם: קובץ בתיקיית public, וב-DB נתיב יחסי כמו /assets/images/uploads/x.jpg.
//
// משתנים: CLOUDINARY_URL אחד (cloudinary://KEY:SECRET@CLOUD), או שלושה נפרדים:
// CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PUBLIC_ROOT = path.join(__dirname, '..', 'public');

// לכל סוג תיקייה משלו (מקומית), ותיקייה מקבילה ב-Cloudinary
export const UPLOAD_TARGETS = {
    image: '/assets/images/uploads',
    map: '/assets/maps/uploads',
    popup: '/assets/popup/uploads',      // תמונות שנפתחות בחלון (אלמנט "תמונה", תוכן שנחשף במנעול)
    audio: '/assets/audio/uploads'
};

// נקרא בזמן ההעלאה (ולא בטעינת הקובץ), כדי שיהיה אחרי dotenv
const cloudFolder = () => (process.env.CLOUDINARY_FOLDER || 'escape-room').replace(/^\/+|\/+$/g, '');

const hasSplitVars = () =>
    Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

export const isCloudStorage = () => Boolean(process.env.CLOUDINARY_URL || hasSplitVars());

let configured = false;
const getCloudinary = () => {
    if (!configured) {
        // CLOUDINARY_URL נקרא אוטומטית על ידי הספרייה. משתנים נפרדים צריך להעביר ידנית
        if (hasSplitVars()) {
            cloudinary.config({
                cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
                api_key: process.env.CLOUDINARY_API_KEY,
                api_secret: process.env.CLOUDINARY_API_SECRET
            });
        }
        cloudinary.config({ secure: true });
        configured = true;
    }
    return cloudinary;
};

// ב-Cloudinary שמע נשמר כ-resource_type "video" (כך הם מטפלים בקובצי שמע)
const resourceTypeOf = (type) => (type === 'audio' ? 'video' : 'image');

// שם קובץ ייחודי: זמן + אקראי, בלי שם מקורי (שלא יגיעו תווים מוזרים לנתיב)
export const makeFileId = () => `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;

/**
 * מעלה buffer ל-Cloudinary. publicId בלי סיומת. overwrite=false: אם כבר קיים, מחזירים את הקיים
 * (חשוב לסקריפט ההעברה, כדי שהרצה חוזרת לא תשכפל קבצים).
 */
export const uploadBufferToCloud = (buffer, { type, publicId }) => new Promise((resolve, reject) => {
    const stream = getCloudinary().uploader.upload_stream(
        {
            folder: `${cloudFolder()}/${type}`,
            public_id: publicId,
            resource_type: resourceTypeOf(type),
            overwrite: false,
            unique_filename: false
        },
        (err, result) => (err ? reject(err) : resolve(result))
    );
    stream.end(buffer);
});

/**
 * שומר קובץ שהועלה ומחזיר { fileUrl, remove }.
 * fileUrl: מה שנכתב ב-DB (https מלא בענן, או נתיב יחסי מקומית).
 * remove(): מוחק את הקובץ שנשמר, אם הרישום ב-DB נכשל (כדי לא להשאיר קבצים יתומים).
 */
export const storeUpload = async (buffer, { type, ext }) => {
    if (!UPLOAD_TARGETS[type]) throw new Error(`סוג העלאה לא מוכר: ${type}`);
    const fileId = makeFileId();

    if (isCloudStorage()) {
        const result = await uploadBufferToCloud(buffer, { type, publicId: fileId });
        return {
            fileUrl: result.secure_url,
            remove: () => getCloudinary().uploader
                .destroy(result.public_id, { resource_type: result.resource_type })
                .catch(() => {})
        };
    }

    const publicDir = UPLOAD_TARGETS[type];
    const dir = path.join(PUBLIC_ROOT, ...publicDir.split('/').filter(Boolean));
    const filePath = path.join(dir, `${fileId}.${ext}`);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(filePath, buffer, { flag: 'wx' });
    return {
        fileUrl: `${publicDir}/${fileId}.${ext}`,
        remove: () => fs.unlink(filePath).catch(() => {})
    };
};
