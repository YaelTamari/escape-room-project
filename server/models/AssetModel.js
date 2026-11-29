import db from '../config/db.js';

const PUBLIC_COLUMNS = 'id, type, name, file_url, uploaded_by, category';

// category (מיגרציה 009) אופציונלי: למשל 'ambient' = רק מנגינות האווירה
const categoryFilter = (category) => (category ? ' AND category = ?' : '');
const categoryParams = (category) => (category ? [category] : []);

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

export const createAsset = async ({ type, name, fileUrl, uploadedBy }) => {
    const [result] = await db.query(
        'INSERT INTO assets (type, name, file_url, uploaded_by) VALUES (?, ?, ?, ?)',
        [type, name, fileUrl, uploadedBy]
    );
    return result.insertId;
};
