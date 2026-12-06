import db from '../config/db.js';

const PUBLIC_COLUMNS = 'id, type, name, file_url, uploaded_by, category';

// category (מיגרציה 009) אופציונלי: למשל 'ambient' = רק מנגינות האווירה.
// 'music' מיוחד: מוזיקת רקע רגילה לחדר, כלומר בלי קטגוריה (NULL) או 'music' במפורש,
// כך שמנגינות האווירה של ההקלטות ('ambient') וההקלטות עצמן ('recording') לא מופיעות ברשימה.
const categoryFilter = (category) => {
    if (!category) return '';
    if (category === 'music') return " AND (category IS NULL OR category = 'music')";
    return ' AND category = ?';
};
const categoryParams = (category) => (category && category !== 'music' ? [category] : []);

export const countAssetsByType = async (type, category) => {
    const [result] = await db.query(`SELECT COUNT(*) as total FROM assets WHERE type = ?${categoryFilter(category)}`, [type, ...categoryParams(category)]);
    return result[0].total;
};

// החדשים ראשונים, כך שתמונה שהועלתה עכשיו מופיעה בראש הגלריה
export const fetchAssetsByType = async (type, limit, offset, category) => {
    const [assets] = await db.query(
        `SELECT ${PUBLIC_COLUMNS} FROM assets WHERE type = ?${categoryFilter(category)} ORDER BY id DESC LIMIT ? OFFSET ?`,
        [type, ...categoryParams(category), limit, offset]
    );
    return assets;
};

export const findAssetById = async (id) => {
    const [rows] = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM assets WHERE id = ?`, [id]);
    return rows[0];
};

// category אופציונלי (למשל 'recording' להקלטה שהועלתה), ברירת מחדל NULL
export const createAsset = async ({ type, name, fileUrl, uploadedBy, category = null }) => {
    const [result] = await db.query(
        'INSERT INTO assets (type, name, file_url, uploaded_by, category) VALUES (?, ?, ?, ?, ?)',
        [type, name, fileUrl, uploadedBy, category]
    );
    return result.insertId;
};
