import multer from 'multer';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

// סוגי תמונה מותרים: MIME -> סיומת קובץ + בדיקת "חתימה" בינארית (magic bytes)
// הבדיקה הבינארית מונעת העלאה של קובץ אחר ששמו או ה-MIME שלו זויפו.
export const ALLOWED_IMAGE_TYPES = {
    'image/jpeg': { ext: 'jpg', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    'image/png': { ext: 'png', matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    'image/webp': { ext: 'webp', matches: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' }
};

const INVALID_TYPE_MESSAGE = 'אפשר להעלות רק תמונות JPG, PNG או WEBP';

// הקובץ נשמר בזיכרון בלבד. הוא נכתב לדיסק רק אחרי שעבר את כל הבדיקות (בקונטרולר)
const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
            return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', INVALID_TYPE_MESSAGE));
        }
        cb(null, true);
    }
});

const MULTER_MESSAGES = {
    LIMIT_FILE_SIZE: 'הקובץ גדול מדי (מקסימום 5MB)',
    LIMIT_FILE_COUNT: 'אפשר להעלות תמונה אחת בכל פעם',
    LIMIT_UNEXPECTED_FILE: INVALID_TYPE_MESSAGE
};

// עוטף את multer כך ששגיאות העלאה חוזרות כ-400 עם הודעה ברורה בעברית
export const uploadSingleImage = (fieldName) => (req, res, next) => {
    imageUpload.single(fieldName)(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            return res.status(400).json({ success: false, message: MULTER_MESSAGES[err.code] || 'שגיאה בהעלאת הקובץ' });
        }
        next(err);
    });
};


// ---------------------------------------------------------------------
// שמע (12ה): MP3 / WAV / OGG / M4A, וגם WEBM — הפורמט שבו Chrome שומר הקלטה מהמיקרופון.
// גם כאן בודקים חתימה בינארית, כי ה-MIME שהדפדפן שולח לא מחייב.
// ---------------------------------------------------------------------
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10MB

const isMp3 = (b) => b.toString('ascii', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
const isWav = (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE';
const isOgg = (b) => b.toString('ascii', 0, 4) === 'OggS';
const isMp4 = (b) => b.toString('ascii', 4, 8) === 'ftyp';               // m4a / mp4 (הקלטה בספארי)
const isWebm = (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));

// לפי התוכן עצמו (ולא לפי ה-MIME) קובעים את הסוג ואת הסיומת
export const detectAudio = (b) => {
    if (!b || b.length < 12) return null;
    if (isWav(b)) return 'wav';
    if (isOgg(b)) return 'ogg';
    if (isMp4(b)) return 'm4a';
    if (isWebm(b)) return 'webm';
    if (isMp3(b)) return 'mp3';
    return null;
};

const INVALID_AUDIO_MESSAGE = 'אפשר להעלות רק קובצי שמע MP3, WAV, OGG או M4A';

const audioUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_AUDIO_BYTES, files: 1 },
    fileFilter: (req, file, cb) => {
        if (!/^(audio|video)\//.test(file.mimetype) && file.mimetype !== 'application/octet-stream') {
            return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', INVALID_AUDIO_MESSAGE));
        }
        cb(null, true);
    }
});

const AUDIO_MESSAGES = {
    LIMIT_FILE_SIZE: 'קובץ השמע גדול מדי (מקסימום 10MB)',
    LIMIT_FILE_COUNT: 'אפשר להעלות קובץ אחד בכל פעם',
    LIMIT_UNEXPECTED_FILE: INVALID_AUDIO_MESSAGE
};

export const uploadSingleAudio = (fieldName) => (req, res, next) => {
    audioUpload.single(fieldName)(req, res, (err) => {
        if (!err) return next();
        if (err instanceof multer.MulterError) {
            return res.status(400).json({ success: false, message: AUDIO_MESSAGES[err.code] || 'שגיאה בהעלאת הקובץ' });
        }
        next(err);
    });
};
