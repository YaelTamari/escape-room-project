import db from '../config/db.js';

const toJson = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

const RoomElement = {
    // לעמוד הניהול (מנהלת שיצרה את החדר בלבד): כולל config ו-secret_content,
    // כדי שהמפתחת תראה את הקוד שהגדירה
    getAllByRoomId: async (roomId) => {
        const [rows] = await db.execute(
            `SELECT re.*, a.file_url, a.name as asset_name
             FROM room_elements re
             LEFT JOIN assets a ON re.asset_id = a.id
             WHERE re.room_id = ?
             ORDER BY re.id ASC`,
            [roomId]
        );
        return rows;
    },

    findById: async (id) => {
        const [rows] = await db.execute('SELECT * FROM room_elements WHERE id = ?', [id]);
        return rows[0];
    },

    // config / secret_content: אובייקטים (נשמרים כ-JSON). לאלמנטים ישנים (מגילה, תמונה) הם null.
    // question_id: השלב שבו האלמנט מופיע. null = בכל השלבים
    create: async (roomId, elementData) => {
        const { element_type, button_label, asset_id, element_text, config, secret_content, question_id } = elementData;
        const [result] = await db.execute(
            `INSERT INTO room_elements (room_id, element_type, button_label, asset_id, element_text, config, secret_content, question_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [roomId, element_type, button_label, asset_id || null, element_text || null, toJson(config), toJson(secret_content), question_id || null]
        );
        return result.insertId;
    },

    // עריכה: כל השדות מתעדכנים יחד (הבקר כבר בדק אותם). room_id לא משתנה
    update: async (id, elementData) => {
        const { element_type, button_label, asset_id, element_text, config, secret_content, question_id } = elementData;
        const [result] = await db.execute(
            `UPDATE room_elements
             SET element_type = ?, button_label = ?, asset_id = ?, element_text = ?, config = ?, secret_content = ?, question_id = ?
             WHERE id = ?`,
            [element_type, button_label, asset_id || null, element_text || null, toJson(config), toJson(secret_content), question_id || null, id]
        );
        return result.affectedRows > 0;
    },

    // מוודא שהשאלה (השלב) שייכת לאותו חדר, כדי שאי אפשר יהיה לשייך אלמנט לשלב של חדר אחר
    questionBelongsToRoom: async (questionId, roomId) => {
        const [[row]] = await db.query('SELECT 1 AS ok FROM questions WHERE id = ? AND room_id = ?', [questionId, roomId]);
        return !!row;
    },

    // "נעילה מחדש": מוחק את הפתיחות של השחקן, כך שמנעול נשאר פתוח רק בסיבוב המשחק הנוכחי.
    // בלי questionId: כל המנעולים בחדר (כניסה חדשה). עם questionId: המנעולים של השלב הזה
    // ושל "כל השלבים" (לחיצה על "נסה שוב"). מחזיר כמה מנעולים ננעלו
    relockForUser: async (userId, { roomId, questionId = null }) => {
        const stageFilter = questionId ? 'AND (e.question_id = ? OR e.question_id IS NULL)' : '';
        const params = questionId ? [userId, roomId, questionId] : [userId, roomId];
        const [result] = await db.query(
            `DELETE u FROM element_unlocks u
             JOIN room_elements e ON e.id = u.element_id
             WHERE u.user_id = ? AND e.room_id = ? ${stageFilter}`,
            params
        );
        // אותו דבר לתחנות במפות (חפצים שהוזזו ותחנות נעולות שנפתחו)
        const [stations] = await db.query(
            `DELETE u FROM element_station_reveals u
             JOIN room_elements e ON e.id = u.element_id
             WHERE u.user_id = ? AND e.room_id = ? ${stageFilter}`,
            params
        );
        return result.affectedRows + stations.affectedRows;
    },

    delete: async (id) => {
        const [result] = await db.execute('DELETE FROM room_elements WHERE id = ?', [id]);
        return result.affectedRows > 0;
    },

    // ---------------------------------------------------------------------
    // משחק (שלב 12ב): פתיחת מנעולים
    // ---------------------------------------------------------------------

    // stationId (12ג+12ד): תחנה במפה. בלי stationId — מנעול רגיל (element_unlocks)
    isUnlocked: async (conn, userId, elementId, stationId = '') => {
        const [[row]] = stationId
            ? await conn.query(
                'SELECT 1 AS ok FROM element_station_reveals WHERE user_id = ? AND element_id = ? AND station_id = ?',
                [userId, elementId, stationId])
            : await conn.query(
                'SELECT 1 AS ok FROM element_unlocks WHERE user_id = ? AND element_id = ?',
                [userId, elementId]);
        return !!row;
    },

    markUnlocked: async (conn, userId, elementId, stationId = '') => {
        if (stationId) {
            await conn.query(
                'INSERT IGNORE INTO element_station_reveals (user_id, element_id, station_id) VALUES (?, ?, ?)',
                [userId, elementId, stationId]
            );
            return;
        }
        await conn.query(
            'INSERT IGNORE INTO element_unlocks (user_id, element_id) VALUES (?, ?)',
            [userId, elementId]
        );
    },

    // ניסיונות שגויים בחלון הזמן האחרון. השעון הוא של ה-DB (כמו בניסיונות השלבים)
    recentFailures: async (conn, userId, elementId, windowSeconds, stationId = '') => {
        const [[row]] = await conn.query(
            `SELECT COUNT(*) AS failures,
                    TIMESTAMPDIFF(MICROSECOND, MAX(attempted_at), NOW(3)) DIV 1000 AS since_last_ms
             FROM element_attempts
             WHERE user_id = ? AND element_id = ? AND station_id = ? AND success = 0
               AND attempted_at > NOW(3) - INTERVAL ? SECOND`,
            [userId, elementId, stationId, windowSeconds]
        );
        return { failures: Number(row.failures), sinceLastMs: row.since_last_ms === null ? null : Number(row.since_last_ms) };
    },

    logAttempt: async (conn, userId, elementId, success, stationId = '') => {
        await conn.query(
            'INSERT INTO element_attempts (user_id, element_id, station_id, success) VALUES (?, ?, ?, ?)',
            [userId, elementId, stationId, success ? 1 : 0]
        );
    },

    getAsset: async (assetId) => {
        if (!assetId) return null;
        const [[row]] = await db.query('SELECT id, type, file_url, category FROM assets WHERE id = ?', [assetId]);
        return row || null;
    },

    getAssetUrl: async (assetId) => {
        if (!assetId) return null;
        const [[row]] = await db.query('SELECT file_url FROM assets WHERE id = ?', [assetId]);
        return row?.file_url || null;
    }
};

export default RoomElement;
