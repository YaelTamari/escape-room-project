import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { countAssetsByType, fetchAssetsByType, findAssetById, createAsset } from '../models/AssetModel.js';
import { ALLOWED_IMAGE_TYPES, detectAudio } from '../middleware/uploadMiddleware.js';
import { sendServerError } from '../utils/httpErrors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// קבצים שמנהלים מעלים נשמרים בתת-תיקייה uploads, נפרדת מהקבצים המובנים.
// לכל סוג תיקייה משלו: רקעי חדרים, מפות (12ג+12ד, נפרדות מהרקעים) והקלטות (12ה)
const PUBLIC_ROOT = path.join(__dirname, '..', 'public');
const UPLOAD_TARGETS = {
    image: '/assets/images/uploads',
    map: '/assets/maps/uploads',
    popup: '/assets/popup/uploads',      // תמונות שנפתחות בחלון (אלמנט "תמונה", תוכן שנחשף במנעול)
    audio: '/assets/audio/uploads'
};

const MAX_PAGE_SIZE = 50;
const MAX_NAME_LENGTH = 100; // לפי העמודה assets.name

export const getAssetsPaginated = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), MAX_PAGE_SIZE);
        const type = req.query.type;
        // סינון אופציונלי לפי קטגוריה (למשל ambient). רק אותיות קטנות, כדי שלא יגיע ערך מוזר ל-SQL
        const category = /^[a-z]{1,20}$/.test(req.query.category || '') ? req.query.category : null;
        const offset = (page - 1) * limit;

        const totalAssets = await countAssetsByType(type, category);
        const assets = await fetchAssetsByType(type, limit, offset, category);

        res.json({
            success: true,
            assets,
            hasMore: offset + assets.length < totalAssets
        });
    } catch (err) {
        sendServerError(res, err, 'שגיאה במשיכת מאגר האלמנטים');
    }
};

export const getAssetById = async (req, res) => {
    try {
        const asset = await findAssetById(req.params.id);
        if (!asset) return res.status(404).json({ success: false, message: 'הקובץ לא נמצא' });
        res.json({ success: true, asset });
    } catch (err) {
        sendServerError(res, err, 'שגיאה במשיכת הקובץ');
    }
};

// multer מפענח שמות קבצים כ-latin1. ממירים בחזרה ל-UTF-8 כדי לשמור שמות בעברית
const decodeOriginalName = (originalname, fallback = 'תמונת רקע') => {
    const decoded = Buffer.from(originalname || '', 'latin1').toString('utf8');
    const withoutExt = path.parse(decoded).name.replace(/[\u0000-\u001f<>]/g, '').trim();
    return (withoutExt || fallback).slice(0, MAX_NAME_LENGTH);
};

// שם שהמפתחת כתבה בטופס (למשל להקלטה), אם יש. אחרת שם הקובץ
const chooseName = (req, fallback) => {
    const typed = String(req.body?.name || '').replace(/[\u0000-\u001f<>]/g, '').trim();
    return (typed || decodeOriginalName(req.file.originalname, fallback)).slice(0, MAX_NAME_LENGTH);
};

// כתיבה לדיסק ורישום ב-DB. אם הרישום נכשל, הקובץ נמחק כדי לא להשאיר קבצים יתומים
const saveUpload = async (req, res, { type, ext, name, message, category = null }) => {
    const publicDir = UPLOAD_TARGETS[type];
    const dir = path.join(PUBLIC_ROOT, ...publicDir.split('/').filter(Boolean));
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const filePath = path.join(dir, fileName);
    const fileUrl = `${publicDir}/${fileName}`;

    try {
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(filePath, req.file.buffer, { flag: 'wx' });
    } catch (err) {
        return sendServerError(res, err, 'שמירת הקובץ נכשלה');
    }

    try {
        const id = await createAsset({ type, name, fileUrl, uploadedBy: req.user.id, category });
        res.status(201).json({ success: true, message, asset: { id, type, name, file_url: fileUrl, uploaded_by: req.user.id, category } });
    } catch (err) {
        await fs.unlink(filePath).catch(() => {});
        sendServerError(res, err, 'שמירת הקובץ נכשלה');
    }
};

export const uploadBackgroundImage = async (req, res) => {
    const file = req.file;
    if (!file) {
        return res.status(400).json({ success: false, message: 'לא נבחרה תמונה להעלאה' });
    }

    const typeInfo = ALLOWED_IMAGE_TYPES[file.mimetype];
    if (!typeInfo || !typeInfo.matches(file.buffer)) {
        return res.status(400).json({ success: false, message: 'הקובץ אינו תמונה תקינה מסוג JPG, PNG או WEBP' });
    }

    // kind=map: מפה למפה האינטראקטיבית · kind=popup: תמונה שנפתחת בחלון (אלמנט תמונה / מה שנחשף במנעול)
    // כל ערך אחר: רקע חדר (image), כמו קודם
    const KINDS = { map: { label: 'מפה', message: 'המפה הועלתה' }, popup: { label: 'תמונה', message: 'התמונה הועלתה' } };
    const type = KINDS[req.body?.kind] ? req.body.kind : 'image';
    await saveUpload(req, res, {
        type,
        ext: typeInfo.ext,
        name: chooseName(req, KINDS[type]?.label || 'תמונת רקע'),
        message: KINDS[type]?.message || 'התמונה הועלתה'
    });
};

// POST /api/assets/upload-audio — קובץ שמע או הקלטה מהמיקרופון (12ה)
export const uploadAudio = async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, message: 'לא נבחר קובץ שמע' });
    const ext = detectAudio(req.file.buffer);
    if (!ext) return res.status(400).json({ success: false, message: 'הקובץ אינו קובץ שמע תקין (MP3, WAV, OGG או M4A)' });
    await saveUpload(req, res, { type: 'audio', ext, name: chooseName(req, 'הקלטה'), message: 'השמע הועלה', category: 'recording' });
};

