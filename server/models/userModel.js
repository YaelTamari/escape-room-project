import db from '../config/db.js';

export const ROLES = Object.freeze({ PLAYER: 'player', DEVELOPER: 'developer' });

const User = {

    findByUsername: async (username) => {
        const [rows] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
        return rows[0];
    },

    // פרטים בסיסיים בלבד (בלי סיסמה). משמש את verifyToken לקריאת התפקיד העדכני
    findPublicById: async (userId) => {
        const [rows] = await db.query('SELECT id, username, role, points FROM users WHERE id = ?', [userId]);
        return rows[0];
    },

    create: async (username, password, role) => {
        const [result] = await db.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, password, role]
        );
        return result.insertId;
    },

    updatePassword: async (userId, passwordHash) => {
        await db.query('UPDATE users SET password = ? WHERE id = ?', [passwordHash, userId]);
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
