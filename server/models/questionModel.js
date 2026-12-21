import db from '../config/db.js';

const create = async (
    roomId,
    questionText,
    correctAnswer,
    hintText,
    questionOrder,
    successMessage,
    storyText,
    questionType,
    optionA,
    optionB,
    optionC,
    optionD,
    timeLimitSeconds = null,
    secondHintText = null,
    secondHintCost = 2
) => {
    const [result] = await db.query(
        `INSERT INTO questions
        (
            room_id,
            question_text,
            correct_answer,
            hint_text,
            question_order,
            success_message,
            story_text,
            question_type,
            option_a,
            option_b,
            option_c,
            option_d,
            time_limit_seconds,
            second_hint_text,
            second_hint_cost
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            roomId,
            questionText,
            correctAnswer,
            hintText,
            questionOrder,
            successMessage,
            storyText,
            questionType,
            optionA,
            optionB,
            optionC,
            optionD,
            timeLimitSeconds,
            secondHintText,
            secondHintCost
        ]
    );

    return result.insertId;
};

const findSafeByRoom = async (roomId) => {
    const query = `
        SELECT 
            id, room_id, question_text, question_order, 
            success_message, story_text, question_type, time_limit_seconds, 
            option_a, option_b, option_c, option_d,
            -- כמה רמזים יש (בלי לחשוף אותם): לכפתור הרמז הדינמי במשחק (12ו)
            CASE
                WHEN hint_text IS NULL OR TRIM(hint_text) = '' THEN 0
                WHEN second_hint_text IS NULL OR TRIM(second_hint_text) = '' THEN 1
                ELSE 2
            END AS hint_count,
            second_hint_cost
        FROM questions 
        WHERE room_id = ?
        ORDER BY question_order ASC, id ASC
    `;
    const [rows] = await db.query(query, [roomId]);
    return rows;
};

const findByRoom = async (roomId) => {
    const [rows] = await db.query('SELECT * FROM questions WHERE room_id = ? ORDER BY question_order ASC', [roomId]);
    return rows;
};

const findById = async (questionId) => {
    const [rows] = await db.query('SELECT * FROM questions WHERE id = ?', [questionId]);
    return rows[0]; 
};

const update = async (
    questionId,
    questionText,
    correctAnswer,
    hintText,
    questionOrder,
    successMessage,
    storyText,
    questionType,
    optionA,
    optionB,
    optionC,
    optionD,
    timeLimitSeconds = null,
    secondHintText = null,
    secondHintCost = 2
) => {
    await db.query(
        `UPDATE questions
         SET
            question_text = ?,
            correct_answer = ?,
            hint_text = ?,
            question_order = ?,
            success_message = ?,
            story_text = ?,
            question_type = ?,
            option_a = ?,
            option_b = ?,
            option_c = ?,
            option_d = ?,
            time_limit_seconds = ?,
            second_hint_text = ?,
            second_hint_cost = ?
         WHERE id = ?`,
        [
            questionText,
            correctAnswer,
            hintText,
            questionOrder,
            successMessage,
            storyText,
            questionType,
            optionA,
            optionB,
            optionC,
            optionD,
            timeLimitSeconds,
            secondHintText,
            secondHintCost,
            questionId
        ]
    );
};

const remove = async (questionId) => {
    await db.query('DELETE FROM questions WHERE id = ?', [questionId]);
};

export default {
    create,
    findSafeByRoom,
    findByRoom,
    findById,
    update,
    remove
};