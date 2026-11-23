import db from '../config/db.js';

const PUBLIC_COLUMNS = 'id, type, name, file_url, uploaded_by';

export const countAssetsByType = async (type) => {
    const [result] = await db.query('SELECT COUNT(*) as total FROM assets WHERE type = ?', [type]);
    return result[0].total;
};

// החדשים ראשונים, כך שתמונה שהועלתה עכשיו מופיעה בראש הגלריה
export const fetchAssetsByType = async (type, limit, offset) => {
    const [assets] = await db.query(
        `SELECT ${PUBLIC_COLUMNS} FROM assets WHERE type = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
        [type, limit, offset]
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
