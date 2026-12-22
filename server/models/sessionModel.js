import db from '../config/db.js';

// =====================================================================
// refresh_sessions: חיבור שנשמר, שורה לכל טוקן. הטוקן עצמו לא נשמר, רק ה-SHA-256 שלו.
// כל הזמנים מחושבים ב-DB (NOW()), כדי שלא יהיו פערי שעון בין השרת ל-DB.
// =====================================================================

const SessionModel = {
    create: async ({ userId, familyId, tokenHash, remember, ttlSeconds, userAgent }, conn = db) => {
        const [result] = await conn.query(
            `INSERT INTO refresh_sessions (user_id, family_id, token_hash, remember, expires_at, user_agent)
             VALUES (?, ?, ?, ?, NOW() + INTERVAL ? SECOND, ?)`,
            [userId, familyId, tokenHash, remember ? 1 : 0, ttlSeconds, userAgent ? String(userAgent).slice(0, 255) : null]
        );
        return result.insertId;
    },

    // נעילת השורה (FOR UPDATE): שתי בקשות רענון עם אותו טוקן לא יחליפו אותו פעמיים
    findByHashForUpdate: async (conn, tokenHash) => {
        const [rows] = await conn.query(
            `SELECT s.*, (s.expires_at > NOW()) AS alive,
                    TIMESTAMPDIFF(SECOND, s.rotated_at, NOW()) AS seconds_since_rotation
             FROM refresh_sessions s WHERE s.token_hash = ? FOR UPDATE`,
            [tokenHash]
        );
        return rows[0];
    },

    markRotated: async (conn, id) => {
        await conn.query('UPDATE refresh_sessions SET rotated_at = NOW() WHERE id = ?', [id]);
    },

    // החיבור החדש ממשיך את אותו תוקף של החיבור המקורי (rotation לא מאריך חיבור בלי סוף)
    createRotated: async (conn, old, tokenHash, userAgent) => {
        await conn.query(
            `INSERT INTO refresh_sessions (user_id, family_id, token_hash, remember, expires_at, user_agent)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [old.user_id, old.family_id, tokenHash, old.remember, old.expires_at, userAgent ? String(userAgent).slice(0, 255) : old.user_agent]
        );
    },

    revokeFamily: async (familyId, conn = db) => {
        await conn.query('UPDATE refresh_sessions SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL', [familyId]);
    },

    revokeAllForUser: async (userId, conn = db) => {
        await conn.query('UPDATE refresh_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [userId]);
    },

    // ניקיון: חיבורים שפג תוקפם או בוטלו לפני יותר משבוע
    purgeOldForUser: async (userId, conn = db) => {
        await conn.query(
            `DELETE FROM refresh_sessions
             WHERE user_id = ? AND (expires_at < NOW() - INTERVAL 7 DAY OR revoked_at < NOW() - INTERVAL 7 DAY)`,
            [userId]
        );
    }
};

export default SessionModel;
