import db from '../config/db.js';

// =====================================================================
// password_reset_tokens: קישורי איפוס חד-פעמיים. נשמר רק ה-SHA-256 של הטוקן.
// =====================================================================

const PasswordResetModel = {
    // קישור חדש מבטל את כל הקישורים הקודמים שלא נוצלו (רק האחרון עובד)
    createReplacingOld: async (userId, tokenHash, ttlSeconds, conn = db) => {
        await conn.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [userId]);
        await conn.query(
            'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ? SECOND)',
            [userId, tokenHash, ttlSeconds]
        );
    },

    // כמה קישורים נשלחו למשתמש בשעה האחרונה (הגנה מהצפת תיבת הדואר שלו)
    countRecent: async (userId) => {
        const [[row]] = await db.query(
            'SELECT COUNT(*) AS n FROM password_reset_tokens WHERE user_id = ? AND created_at > NOW() - INTERVAL 1 HOUR',
            [userId]
        );
        return Number(row.n);
    },

    // מצב הקישור: 'valid' / 'expired' / 'used' / 'invalid'. lock = נעילה בזמן האיפוס עצמו
    find: async (tokenHash, conn = db, { lock = false } = {}) => {
        const [rows] = await conn.query(
            `SELECT id, user_id, used_at, (expires_at > NOW()) AS alive
             FROM password_reset_tokens WHERE token_hash = ?${lock ? ' FOR UPDATE' : ''}`,
            [tokenHash]
        );
        return rows[0];
    },

    markUsed: async (conn, id) => {
        await conn.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [id]);
    },

    invalidateAllForUser: async (conn, userId) => {
        await conn.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [userId]);
    }
};

export const resetTokenState = (row) => {
    if (!row) return 'invalid';
    if (row.used_at) return 'used';
    if (!Number(row.alive)) return 'expired';
    return 'valid';
};

export default PasswordResetModel;
