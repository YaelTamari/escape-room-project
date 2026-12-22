import db from '../config/db.js';

export const ROLES = Object.freeze({ PLAYER: 'player', DEVELOPER: 'developer' });

const User = {

    findByUsername: async (username) => {
        const [rows] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
        return rows[0];
    },

    // פרטים בסיסיים בלבד (בלי סיסמה). משמש את verifyToken לקריאת התפקיד העדכני
    findPublicById: async (userId) => {
        const [rows] = await db.query('SELECT id, username, role, points, password_changed_at FROM users WHERE id = ?', [userId]);
        return rows[0];
    },

    // התחברות עם אימייל (מיגרציה 012). האימייל נשמר תמיד באותיות קטנות
    findByEmail: async (email) => {
        const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        return rows[0];
    },

    // האם האימייל כבר שייך למשתמש אחר (exceptId = המשתמש עצמו, בעדכון פרופיל)
    emailTaken: async (email, exceptId = 0) => {
        const [rows] = await db.query('SELECT id FROM users WHERE email = ? AND id <> ?', [email, exceptId]);
        return rows.length > 0;
    },

    // הפרופיל המלא, בלי הסיסמה
    findProfileById: async (userId) => {
        const [rows] = await db.query('SELECT id, username, role, points, full_name, email, phone, password_changed_at, (password IS NOT NULL) AS has_password, (google_sub IS NOT NULL) AS google_linked FROM users WHERE id = ?', [userId]);
        return rows[0];
    },

    create: async (username, password, role, { fullName = null, email = null, phone = null } = {}) => {
        const [result] = await db.query(
            'INSERT INTO users (username, password, role, full_name, email, phone) VALUES (?, ?, ?, ?, ?, ?)',
            [username, password, role, fullName, email, phone]
        );
        return result.insertId;
    },

    updateProfile: async (userId, { fullName, email, phone }) => {
        await db.query('UPDATE users SET full_name = ?, email = ?, phone = ? WHERE id = ?', [fullName, email, phone, userId]);
    },

    // גיבוב מחדש של אותה סיסמה (פורמט חדש). לא מנתק חיבורים
    updatePassword: async (userId, passwordHash) => {
        await db.query('UPDATE users SET password = ? WHERE id = ?', [passwordHash, userId]);
    },

    // סיסמה חדשה (החלפה / איפוס): password_changed_at מבטל כל טוקן גישה שהונפק לפני כן.
    // הזמן נלקח מהשעון של השרת (לא NOW() של ה-DB), כי גם זמן ההנפקה של הטוקן (iat) נלקח ממנו.
    // מחזיר את הזמן, כדי שהטוקן החדש של אותו מכשיר יונפק "אחריו"
    setNewPassword: async (userId, passwordHash, conn = db) => {
        const changedAt = new Date();
        await conn.query('UPDATE users SET password = ?, password_changed_at = ? WHERE id = ?', [passwordHash, changedAt, userId]);
        return changedAt;
    },

    findById: async (userId, conn = db) => {
        const [rows] = await conn.query('SELECT * FROM users WHERE id = ?', [userId]);
        return rows[0];
    },

    // התחברות עם Google: המזהה הקבוע (sub) של החשבון אצל Google
    findByGoogleSub: async (sub) => {
        const [rows] = await db.query('SELECT * FROM users WHERE google_sub = ?', [sub]);
        return rows[0];
    },

    linkGoogle: async (userId, sub) => {
        await db.query('UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL', [sub, userId]);
    },

    usernameTaken: async (username) => {
        const [rows] = await db.query('SELECT id FROM users WHERE username = ?', [username]);
        return rows.length > 0;
    },

    // משתמש חדש מ-Google: בלי סיסמה (NULL), עם האימייל המאומת של Google
    createFromGoogle: async ({ username, fullName, email, googleSub, role }) => {
        const [result] = await db.query(
            'INSERT INTO users (username, password, role, full_name, email, google_sub) VALUES (?, NULL, ?, ?, ?, ?)',
            [username, role, fullName, email, googleSub]
        );
        return result.insertId;
    },

    getTopPlayers: async () => {
        // מנהלים לא מופיעים בטבלת המובילים
        const [rows] = await db.query(
            'SELECT username, points FROM users WHERE role = ? ORDER BY points DESC LIMIT 10',
            [ROLES.PLAYER]
        );
        return rows;
    },

    // טבלת המובילים (שלב 8): שחקנים בלבד, מנהלות מוסתרות.
    // בשוויון נקודות: מי שהשלים יותר שלבים קודם, ואחר כך לפי שם (סדר קבוע).
    getLeaderboard: async (limit = 10) => {
        const [rows] = await db.query(
            `SELECT u.id, u.username, u.points,
                    (SELECT COUNT(*) FROM player_question_status s
                     WHERE s.user_id = u.id AND s.completed_at IS NOT NULL) AS completed_stages
             FROM users u
             WHERE u.role = ?
             ORDER BY u.points DESC, completed_stages DESC, u.username ASC
             LIMIT ?`,
            [ROLES.PLAYER, limit]
        );
        return rows;
    },

    // היכל התהילה: לכל שחקן ולכל חדר שבו שיחק — סכום השיאים, כמה שלבים הושלמו, כמה שלבים יש בחדר,
    // והאם לחדר יש שעון חול (המקסימום לשלב: 10 עם שעון, 7 בלי). מזה מחושבים חדרים שהושלמו וכוכבים
    getRoomStatsForUsers: async (userIds) => {
        if (!userIds.length) return [];
        const [rows] = await db.query(
            `SELECT s.user_id, q.room_id,
                    SUM(s.best_score) AS best_total,
                    SUM(s.completed_at IS NOT NULL) AS completed,
                    (SELECT COUNT(*) FROM questions qq WHERE qq.room_id = q.room_id) AS stage_count,
                    r.timer_enabled
             FROM player_question_status s
             JOIN questions q ON q.id = s.question_id
             JOIN rooms r ON r.id = q.room_id
             WHERE s.user_id IN (?)
             GROUP BY s.user_id, q.room_id, r.timer_enabled`,
            [userIds]
        );
        return rows;
    },

    // המיקום של שחקן: 1 + מספר השחקנים שיש להם יותר נקודות (שוויון = אותו מקום)
    getPlayerRank: async (userId) => {
        const [[row]] = await db.query(
            `SELECT u.points,
                    1 + (SELECT COUNT(*) FROM users o WHERE o.role = ? AND o.points > u.points) AS player_rank,
                    (SELECT COUNT(*) FROM users p WHERE p.role = ?) AS total_players
             FROM users u
             WHERE u.id = ? AND u.role = ?`,
            [ROLES.PLAYER, ROLES.PLAYER, userId, ROLES.PLAYER]
        );
        return row;
    },

    // רשימת משתמשים לעמוד הניהול: מנהלים ראשונים, אחר כך לפי שם
    getAllForAdmin: async () => {
        const [rows] = await db.query(
            `SELECT id, username, role, points
             FROM users
             ORDER BY (role = ?) DESC, username ASC`,
            [ROLES.DEVELOPER]
        );
        return rows;
    },

    // שינוי תפקיד בטרנזקציה עם נעילת שורות, כדי ששתי פעולות במקביל
    // לא יוכלו להשאיר את האתר בלי אף מנהל/ת.
    // מחזיר { user } או { error: 'not_found' | 'last_admin' }
    updateRoleSafely: async (targetId, newRole) => {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();

            const [[target]] = await connection.query(
                'SELECT id, username, role, points FROM users WHERE id = ? FOR UPDATE',
                [targetId]
            );

            if (!target) {
                await connection.rollback();
                return { error: 'not_found' };
            }

            if (target.role === newRole) {
                await connection.commit();
                return { user: target, unchanged: true };
            }

            if (target.role === ROLES.DEVELOPER && newRole !== ROLES.DEVELOPER) {
                const [developers] = await connection.query(
                    'SELECT id FROM users WHERE role = ? FOR UPDATE',
                    [ROLES.DEVELOPER]
                );
                if (developers.length <= 1) {
                    await connection.rollback();
                    return { error: 'last_admin' };
                }
            }

            await connection.query('UPDATE users SET role = ? WHERE id = ?', [newRole, targetId]);
            await connection.commit();
            return { user: { ...target, role: newRole } };
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    }
};

export default User;
