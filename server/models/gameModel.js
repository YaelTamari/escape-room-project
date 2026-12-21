import db from '../config/db.js';

// =====================================================================
// מודל המשחק
// ---------------------------------------------------------------------
// פונקציות שמקבלות `conn` רצות בתוך טרנזקציה (ראו utils/withTransaction.js).
// פונקציות בלי `conn` רצות ישירות על ה-pool, לקריאות פשוטות.
// =====================================================================


// ---------------------------------------------------------------------
// פונקציות קיימות (נשארות בשביל תאימות לאחור)
// ---------------------------------------------------------------------

const logWrongAttempt = async (userId, questionId, conn = db) => {
    await conn.query(
        `INSERT INTO player_question_status (user_id, question_id, hint_used, is_correct, wrong_attempts)
         VALUES (?, ?, FALSE, FALSE, 1)
         ON DUPLICATE KEY UPDATE wrong_attempts = wrong_attempts + 1`,
        [userId, questionId]
    );
};

// בדיקה האם יש כבר התקדמות קיימת לחדר הזה
const getProgress = async (userId, roomId) => {
    const [rows] = await db.query(
        'SELECT * FROM player_progress WHERE user_id = ? AND room_id = ?',
        [userId, roomId]
    );
    return rows[0];
};

// יצירת רשומת התקדמות לחדר, אם עוד אין.
// שינוי בשלב 8: כניסה חוזרת כבר לא מאפסת את is_completed.
// קודם כל כניסה סימנה חדר שפוצח כ"לא הושלם", ועכשיו אפשר לחזור לשפר שיא.
const createProgress = async (userId, roomId) => {
    await db.query(
        'INSERT INTO player_progress (user_id, room_id, is_completed) VALUES (?, ?, FALSE) ON DUPLICATE KEY UPDATE user_id = user_id',
        [userId, roomId]
    );
};

// שליפת הסטטוס של שחקן מול שאלה ספציפית
const getQuestionStatus = async (userId, questionId) => {
    const [rows] = await db.query(
        'SELECT * FROM player_question_status WHERE user_id = ? AND question_id = ?',
        [userId, questionId]
    );
    return rows[0];
};

const useHint = async (userId, questionId, conn = db) => {
    await conn.query(
        `INSERT INTO player_question_status (user_id, question_id, hint_used, is_correct)
         VALUES (?, ?, TRUE, FALSE)
         ON DUPLICATE KEY UPDATE hint_used = TRUE`,
        [userId, questionId]
    );
};

// סימון שהשאלה נפתרה בהצלחה
const markQuestionCorrect = async (userId, questionId) => {
    await db.query(
        `INSERT INTO player_question_status (user_id, question_id, hint_used, is_correct)
         VALUES (?, ?, FALSE, TRUE)
         ON DUPLICATE KEY UPDATE is_correct = TRUE`,
        [userId, questionId]
    );
};

const completeRoom = async (userId, roomId, conn = db) => {
    await conn.query(
        `INSERT INTO player_progress (user_id, room_id, is_completed) VALUES (?, ?, TRUE)
         ON DUPLICATE KEY UPDATE is_completed = TRUE`,
        [userId, roomId]
    );
};

// הוספת נקודות ישירות לטבלת המשתמש (users)
const updateUserPoints = async (userId, pointsToAdd, conn = db) => {
    await conn.query(
        'UPDATE users SET points = points + ? WHERE id = ?',
        [pointsToAdd, userId]
    );
};


// ---------------------------------------------------------------------
// שלבים והתקדמות
// ---------------------------------------------------------------------

// כל שאלות החדר לפי הסדר, עם השיא של השחקן בכל אחת.
// ORDER BY id נוסף כשובר שוויון, כדי שהסדר יהיה קבוע גם אם לשתי שאלות אותו question_order.
const getRoomStages = async (userId, roomId, conn = db) => {
    const [rows] = await conn.query(
        `SELECT q.id, q.question_order, q.time_limit_seconds,
                s.best_score, s.best_time_left, s.completed_at
         FROM questions q
         LEFT JOIN player_question_status s ON s.question_id = q.id AND s.user_id = ?
         WHERE q.room_id = ?
         ORDER BY q.question_order ASC, q.id ASC`,
        [userId, roomId]
    );
    return rows;
};

// התקדמות בכל החדרים בשאילתה אחת (בשביל הלובי, שלב 10)
const getAllRoomsProgress = async (userId) => {
    const [rows] = await db.query(
        `SELECT r.id AS room_id, r.title, r.min_points_required, r.timer_enabled, r.timer_seconds,
                q.id, q.question_order, q.time_limit_seconds,
                s.best_score, s.completed_at
         FROM rooms r
         LEFT JOIN questions q ON q.room_id = r.id
         LEFT JOIN player_question_status s ON s.question_id = q.id AND s.user_id = ?
         ORDER BY r.id ASC, q.question_order ASC, q.id ASC`,
        [userId]
    );
    return rows;
};


// ---------------------------------------------------------------------
// ניסיונות (stage_attempts) — רצות בתוך טרנזקציה
// ---------------------------------------------------------------------

// "מנעול" לכל שחקן: נועלים את השורה שלו ב-users עד סוף הטרנזקציה.
// כך שתי בקשות במקביל של אותו שחקן (למשל לחיצה כפולה, או React שמריץ effect פעמיים)
// מחכות אחת לשנייה, ולא יוצרות שני ניסיונות או מוסיפות נקודות פעמיים.
const lockUser = async (conn, userId) => {
    const [[user]] = await conn.query(
        'SELECT id, role, points FROM users WHERE id = ? FOR UPDATE',
        [userId]
    );
    return user;
};

// הזמן שעבר מחושב ב-DB עצמו (NOW(3) מול started_at), ולא ב-Node.
// כך אין תלות באזור הזמן או בשעון של מחשב השרת.
// השהיה (ליטוש 12): בזמן השהיה הספירה "קפואה" ברגע paused_at, ו-paused_ms מחסיר את כל
// זמני ההשהיה הקודמים. כך elapsed_ms הוא תמיד "כמה זמן השחקן באמת שיחק".
// started_ms ו-db_now_ms הם אלפיות שנייה מאז 1970 (UNIX_TIMESTAMP לא תלוי באזור זמן),
// כדי שהלקוח יקבל בדיוק את started_at המקורי, גם אחרי רענון.
const ATTEMPT_COLUMNS = `
    id, user_id, question_id, room_id, started_at, ended_at, time_limit_seconds,
    wrong_attempts, hint_level, status, score, time_left_seconds,
    (paused_at IS NOT NULL) AS is_paused, paused_ms,
    TIMESTAMPDIFF(MICROSECOND, started_at, COALESCE(paused_at, NOW(3))) DIV 1000 - paused_ms AS elapsed_ms,
    ROUND(UNIX_TIMESTAMP(started_at) * 1000) AS started_ms,
    ROUND(UNIX_TIMESTAMP(NOW(3)) * 1000) AS db_now_ms
`;

// ממיר את המספרים (mysql2 מחזיר DECIMAL כמחרוזת) ושומר מתי השורה נקראה ב-Node
const normalizeAttempt = (attempt) => attempt && {
    ...attempt,
    elapsed_ms: Number(attempt.elapsed_ms),
    started_ms: Number(attempt.started_ms),
    db_now_ms: Number(attempt.db_now_ms),
    paused_ms: Number(attempt.paused_ms || 0),
    is_paused: !!Number(attempt.is_paused),
    read_at: Date.now()
};

const getActiveAttempt = async (conn, userId, questionId) => {
    const [[attempt]] = await conn.query(
        `SELECT ${ATTEMPT_COLUMNS}
         FROM stage_attempts
         WHERE user_id = ? AND question_id = ? AND status = 'active'
         ORDER BY id DESC LIMIT 1
         FOR UPDATE`,
        [userId, questionId]
    );
    return normalizeAttempt(attempt);
};

// ---------------------------------------------------------------------
// השהיה והמשך (POST /question/:id/pause, ובחזרה /start)
// ---------------------------------------------------------------------

// "מקפיא" את השעון ברגע הזה. ניסיון שכבר מושהה לא משתנה (לחיצה כפולה לא מזיזה את הרגע)
const pauseAttempt = async (conn, attemptId) => {
    await conn.query(
        `UPDATE stage_attempts SET paused_at = NOW(3)
         WHERE id = ? AND status = 'active' AND paused_at IS NULL`,
        [attemptId]
    );
    return getAttemptById(conn, attemptId);
};

// ממשיך: מוסיף את משך ההשהיה הנוכחית ל-paused_ms, והשעון רץ שוב מאותה שנייה.
// countPause=true: ההשהיה הנוכחית *נספרת* כזמן משחק (רק מנקים את paused_at)
const resumeAttempt = async (conn, attemptId, { countPause = false } = {}) => {
    const addPause = countPause ? '' : 'paused_ms = paused_ms + TIMESTAMPDIFF(MICROSECOND, paused_at, NOW(3)) DIV 1000,';
    await conn.query(
        `UPDATE stage_attempts
         SET ${addPause}
             paused_at = NULL
         WHERE id = ? AND paused_at IS NOT NULL`,
        [attemptId]
    );
    return getAttemptById(conn, attemptId);
};

// הניסיון הפעיל, ואם הוא מושהה — ממשיכים אותו קודם.
// - /start (החזרה הרשמית לחדר): זמן ההשהיה לא נספר.
// - רמז או תשובה בזמן השהיה (בלי לחזור קודם, למשל דרך ה-API): countPause=true, וזמן ההשהיה
//   כן נספר. כך אי אפשר "להקפיא" את השעון, לחשוב בשקט ולענות
const getLiveActiveAttempt = async (conn, userId, questionId, { countPause = false } = {}) => {
    const attempt = await getActiveAttempt(conn, userId, questionId);
    if (attempt?.is_paused) return resumeAttempt(conn, attempt.id, { countPause });
    return attempt;
};

const getLastAttempt = async (conn, userId, questionId) => {
    const [[attempt]] = await conn.query(
        `SELECT ${ATTEMPT_COLUMNS}
         FROM stage_attempts
         WHERE user_id = ? AND question_id = ?
         ORDER BY id DESC LIMIT 1`,
        [userId, questionId]
    );
    return normalizeAttempt(attempt);
};

const getAttemptById = async (conn, attemptId) => {
    const [[attempt]] = await conn.query(
        `SELECT ${ATTEMPT_COLUMNS} FROM stage_attempts WHERE id = ?`,
        [attemptId]
    );
    return normalizeAttempt(attempt);
};

// הזמן לשלב נשמר בתוך הניסיון, כך ששינוי הזמן בחדר לא משפיע על ניסיון שכבר רץ
const createAttempt = async (conn, { userId, questionId, roomId, timeLimitSeconds, hintLevel = 0 }) => {
    const [result] = await conn.query(
        `INSERT INTO stage_attempts (user_id, question_id, room_id, time_limit_seconds, hint_level)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, questionId, roomId, timeLimitSeconds, hintLevel]
    );
    return getAttemptById(conn, result.insertId);
};

const failAttempt = async (conn, attemptId) => {
    await conn.query(
        `UPDATE stage_attempts
         SET status = 'failed', ended_at = NOW(3), score = 0, time_left_seconds = 0
         WHERE id = ? AND status = 'active'`,
        [attemptId]
    );
};

const addWrongAttempt = async (conn, attemptId) => {
    await conn.query(
        'UPDATE stage_attempts SET wrong_attempts = wrong_attempts + 1 WHERE id = ?',
        [attemptId]
    );
};

// דרגת רמז רק עולה (GREATEST), כך שבקשה חוזרת של אותו רמז לא מורידה שוב נקודה
const raiseHintLevel = async (conn, attemptId, level) => {
    await conn.query(
        'UPDATE stage_attempts SET hint_level = GREATEST(hint_level, ?) WHERE id = ?',
        [level, attemptId]
    );
};

const completeAttempt = async (conn, attemptId, { score, timeLeftSeconds }) => {
    await conn.query(
        `UPDATE stage_attempts
         SET status = 'success', ended_at = NOW(3), score = ?, time_left_seconds = ?
         WHERE id = ?`,
        [score, timeLeftSeconds, attemptId]
    );
};


// ---------------------------------------------------------------------
// שיא אישי — רץ בתוך טרנזקציה
// ---------------------------------------------------------------------

const getStatusForUpdate = async (conn, userId, questionId) => {
    const [[status]] = await conn.query(
        'SELECT * FROM player_question_status WHERE user_id = ? AND question_id = ? FOR UPDATE',
        [userId, questionId]
    );
    return status;
};

// שומר את השיא. הערכים מחושבים בבקר (אחרי נעילת השורה), כאן רק כותבים.
// completed_at נקבע רק בפעם הראשונה (COALESCE), כי הוא מתעד מתי השלב נפתח לראשונה.
const saveBestScore = async (conn, userId, questionId, { bestScore, bestTimeLeft }) => {
    await conn.query(
        `INSERT INTO player_question_status
             (user_id, question_id, hint_used, is_correct, best_score, best_time_left, completed_at)
         VALUES (?, ?, FALSE, TRUE, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
             is_correct = TRUE,
             best_score = ?,
             best_time_left = ?,
             completed_at = COALESCE(completed_at, NOW())`,
        [userId, questionId, bestScore, bestTimeLeft, bestScore, bestTimeLeft]
    );
};

const getUserPoints = async (conn, userId) => {
    const [[row]] = await conn.query('SELECT points FROM users WHERE id = ?', [userId]);
    return row ? row.points : 0;
};

export default {
    // קיימות
    logWrongAttempt,
    getProgress,
    createProgress,
    getQuestionStatus,
    useHint,
    markQuestionCorrect,
    completeRoom,
    updateUserPoints,
    // שלב 8
    getRoomStages,
    getAllRoomsProgress,
    lockUser,
    getActiveAttempt,
    getLiveActiveAttempt,
    pauseAttempt,
    resumeAttempt,
    getLastAttempt,
    createAttempt,
    failAttempt,
    addWrongAttempt,
    raiseHintLevel,
    completeAttempt,
    getStatusForUpdate,
    saveBestScore,
    getUserPoints
};
