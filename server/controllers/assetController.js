import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { countAssetsByType, fetchAssetsByType, findAssetById, createAsset } from '../models/AssetModel.js';
import { ALLOWED_IMAGE_TYPES } from '../middleware/uploadMiddleware.js';
import { sendServerError } from '../utils/httpErrors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// תמונות שמנהלים מעלים נשמרות בתת-תיקייה נפרדת מהתמונות המובנות
const UPLOADS_PUBLIC_PATH = '/assets/images/uploads';
const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'assets', 'images', 'uploads');

const MAX_PAGE_SIZE = 50;
const MAX_NAME_LENGTH = 100; // לפי העמודה assets.name

export const getAssetsPaginated = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), MAX_PAGE_SIZE);
        const type = req.query.type;
        const offset = (page - 1) * limit;

        const totalAssets = await countAssetsByType(type);
        const assets = await fetchAssetsByType(type, limit, offset);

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
const decodeOriginalName = (originalname) => {
    const decoded = Buffer.from(originalname, 'latin1').toString('utf8');
    const withoutExt = path.parse(decoded).name.replace(/[\u0000-\u001f<>]/g, '').trim();
    return (withoutExt || 'תמונת רקע').slice(0, MAX_NAME_LENGTH);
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

    // שם קובץ בטוח: בלי עברית ורווחים, ובלי סיכוי להתנגשות או לדריסה
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${typeInfo.ext}`;
    const filePath = path.join(UPLOADS_DIR, fileName);
    const fileUrl = `${UPLOADS_PUBLIC_PATH}/${fileName}`;

    try {
        await fs.mkdir(UPLOADS_DIR, { recursive: true });
        await fs.writeFile(filePath, file.buffer, { flag: 'wx' });
    } catch (err) {
        return sendServerError(res, err, 'שמירת התמונה נכשלה');
    }

    try {
        const name = decodeOriginalName(file.originalname);
        const id = await createAsset({ type: 'image', name, fileUrl, uploadedBy: req.user.id });

        res.status(201).json({
            success: true,
            message: 'התמונה הועלתה',
            asset: { id, type: 'image', name, file_url: fileUrl, uploaded_by: req.user.id }
        });
    } catch (err) {
        // אם הרישום ב-DB נכשל, מוחקים את הקובץ כדי לא להשאיר קבצים יתומים
        await fs.unlink(filePath).catch(() => {});
        sendServerError(res, err, 'שמירת התמונה נכשלה');
    }
};
