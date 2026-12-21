import db from '../config/db.js';

const getAllRooms = async () => {
    const query = `
        SELECT rooms.*, bg_assets.file_url AS cover_image_url 
        FROM rooms 
        LEFT JOIN assets AS bg_assets ON rooms.bg_image_id = bg_assets.id
    `;
    const [rows] = await db.query(query);
    return rows;
};

const getFullRoomDetails = async (roomId) => {
    const query = `
        SELECT r.id, r.title, r.description, r.timer_seconds, r.timer_enabled, r.difficulty_level,
               img.file_url AS bg_image_url,
               aud.file_url AS bg_audio_url
        FROM rooms r
        LEFT JOIN assets img ON r.bg_image_id = img.id
        LEFT JOIN assets aud ON r.bg_audio_id = aud.id
        WHERE r.id = ?
    `;
    const [rows] = await db.query(query, [roomId]);
    return rows[0];
};

// האלמנטים של החדר לשחקן. בכוונה **בלי** secret_content: הקוד והתוכן הנסתר של מנעול
// לא יוצאים מהשרת לפני אימות (שלב 12). unlocked: האם השחקן כבר פתח את המנעול הזה
const getRoomElements = async (roomId, userId = null) => {
    const query = `
        SELECT e.id, e.element_type, e.button_label, a.file_url AS asset_url, e.element_text, e.config, e.question_id,
               (u.user_id IS NOT NULL) AS unlocked
        FROM room_elements e
        LEFT JOIN assets a ON e.asset_id = a.id
        LEFT JOIN element_unlocks u ON u.element_id = e.id AND u.user_id = ?
        WHERE e.room_id = ?
        ORDER BY e.id ASC
    `;
    const [rows] = await db.query(query, [userId, roomId]);
    return rows.map(row => ({ ...row, unlocked: !!row.unlocked }));
};

const create = async (title, description, creatorId, coverImageId, bgImageId, bgAudioId, timerSeconds, minPoints, difficulty, timerEnabled = false) => {
    const [result] = await db.query(
        `INSERT INTO rooms 
        (title, description, creator_id, cover_image_id, bg_image_id, bg_audio_id, timer_seconds, timer_enabled, min_points_required, difficulty_level) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, description, creatorId, coverImageId, bgImageId, bgAudioId, timerSeconds, timerEnabled ? 1 : 0, minPoints, difficulty]
    );
    return result.insertId;
};

const findByCreator = async (creatorId) => {
    const query = `
        SELECT rooms.*, COALESCE(cover_assets.file_url, bg_assets.file_url) AS cover_image_url
        FROM rooms
        LEFT JOIN assets AS cover_assets ON rooms.cover_image_id = cover_assets.id
        LEFT JOIN assets AS bg_assets ON rooms.bg_image_id = bg_assets.id
        WHERE rooms.creator_id = ?
    `;
    const [rows] = await db.query(query, [creatorId]);
    return rows;
};

const update = async (roomId, title, description, coverImageId, bgImageId, bgAudioId, timerSeconds, minPoints, difficulty, timerEnabled = false) => {
    await db.query(
        `UPDATE rooms 
        SET title = ?, description = ?, cover_image_id = ?, bg_image_id = ?, bg_audio_id = ?, timer_seconds = ?, timer_enabled = ?, min_points_required = ?, difficulty_level = ? 
        WHERE id = ?`,
        [title, description, coverImageId, bgImageId, bgAudioId, timerSeconds, timerEnabled ? 1 : 0, minPoints, difficulty, roomId]
    );
};

const remove = async (roomId) => {
    await db.query('DELETE FROM rooms WHERE id = ?', [roomId]);
};

const findById = async (roomId) => {
    const [rows] = await db.query('SELECT * FROM rooms WHERE id = ?', [roomId]);
    return rows[0]; 
};

export default {
    getAllRooms,
    getFullRoomDetails,
    getRoomElements,
    create,
    findByCreator,
    update,
    remove,
    findById
};

