// בדיקות לסיום חדר: השרת הוא שקובע מתי חדר הושלם, לא הלקוח.
// רצות מול ה-DB המקומי בלבד (מסרבות לרוץ מול DB בענן), עם שחקן וחדר זמניים שנמחקים בסוף.
// הרצה: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import db from '../config/db.js';
import JWT_SECRET from '../config/auth.js';
import UserModel from '../models/userModel.js';
import RoomModel from '../models/roomModel.js';
import QuestionModel from '../models/questionModel.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
const isLocalDb = LOCAL_HOSTS.includes(process.env.DB_HOST || 'localhost');
const dbReady = isLocalDb && await db.query('SELECT 1').then(() => true, () => false);
// בלי DB מקומי זמין: הבדיקות מדלגות (ולא נכשלות), עם הסיבה
const skip = !isLocalDb ? 'DB_HOST אינו מקומי: הבדיקות לא רצות מול DB בענן'
    : !dbReady ? 'MySQL המקומי לא רץ: הפעילי אותו ונסי שוב' : false;

let server, base, userId, token, roomId;
const questionIds = [];
const ANSWERS = ['אחת', 'שתיים', 'שלוש'];

const api = async (path, body) => {
    const res = await fetch(`${base}/api${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, body: await res.json() };
};
const finish = () => api(`/game/room/${roomId}/finish`);
const submit = (i, answer) => api(`/game/question/${questionIds[i]}/submit`, { player_answer: answer });
const start = (i) => api(`/game/question/${questionIds[i]}/start`);
const progressRow = async () => {
    const [[row]] = await db.query('SELECT is_completed FROM player_progress WHERE user_id = ? AND room_id = ?', [userId, roomId]);
    return row ? !!row.is_completed : null;
};
const points = async () => (await UserModel.findPublicById(userId)).points;

before(async () => {
    if (skip) return;
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;

    const name = `test_finish_${Date.now()}`;
    userId = await UserModel.create(name, 'not-a-real-hash', 'player');
    token = jwt.sign({ id: userId, role: 'player' }, JWT_SECRET, { expiresIn: '10m' });

    roomId = await RoomModel.create(`חדר בדיקה ${name}`, 'נוצר לבדיקה אוטומטית ונמחק בסוף', userId, null, null, null, 900, 0, 1, false);
    for (const [i, answer] of ANSWERS.entries()) {
        questionIds.push(await QuestionModel.create(roomId, `שאלה ${i + 1}`, answer, 'רמז', i + 1, 'יפה', null, 'text', null, null, null, null));
    }
});

after(async () => {
    if (skip) { await db.end(); return; }
    try {
        if (roomId) await RoomModel.remove(roomId);   // CASCADE: שאלות, התקדמות, ניסיונות
        if (userId) {
            const [tables] = await db.query(
                `SELECT TABLE_NAME t FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'user_id' AND TABLE_NAME NOT LIKE 'backup_%'`);
            for (const { t } of tables) await db.query('DELETE FROM ?? WHERE user_id = ?', [t, userId]);
            await db.query('DELETE FROM users WHERE id = ?', [userId]);
        }
    } finally {
        server?.close();
        await db.end();
    }
});

test('לפני שנפתר משהו: finish נדחה (409) ולא נוצרת שורת "הושלם"', { skip }, async () => {
    const r = await finish();
    assert.equal(r.status, 409);
    assert.equal(r.body.roomCompleted, false);
    assert.equal(r.body.completedStages, 0);
    assert.notEqual(await progressRow(), true);
});

test('ניסיון לעקוף: שליחת דגל "הושלם" בגוף הבקשה לא משנה כלום', { skip }, async () => {
    const r = await api(`/game/room/${roomId}/finish`, { roomCompleted: true, is_completed: true, completedStages: 3 });
    assert.equal(r.status, 409);
    assert.notEqual(await progressRow(), true);
});

test('תשובה נכונה לשלב שאינו האחרון: החדר עדיין לא הושלם', { skip }, async () => {
    await api(`/game/room/${roomId}/enter`);
    await start(0);
    const s1 = await submit(0, 'אחת');
    assert.equal(s1.body.isCorrect, true);
    assert.equal(s1.body.roomCompleted, false);
    await start(1);
    assert.equal((await submit(1, ' שתיים ')).body.isCorrect, true);
    const r = await finish();
    assert.equal(r.status, 409);
    assert.equal(r.body.completedStages, 2);
    assert.notEqual(await progressRow(), true);
});

test('פתיחת השלב האחרון בלי לפתור אותו: לא הושלם', { skip }, async () => {
    const s = await start(2);
    assert.equal(s.status, 200);
    assert.equal((await finish()).status, 409);
    assert.notEqual(await progressRow(), true);
});

test('תשובה שגויה לשלב האחרון: לא הושלם', { skip }, async () => {
    const r = await submit(2, 'לא נכון');
    assert.equal(r.body.isCorrect, false);
    assert.equal((await finish()).status, 409);
    assert.notEqual(await progressRow(), true);
});

test('כניסה מחדש לחדר שנפתר חלקית: ההתקדמות נשמרת והחדר לא הושלם', { skip }, async () => {
    const r = await api(`/game/room/${roomId}/enter`);
    assert.equal(r.body.gameData.roomCompleted, false);
    assert.equal(r.body.gameData.currentStage, 3);
    assert.deepEqual(r.body.gameData.questions.map(q => q.completed), [true, true, false]);
});

test('תשובה נכונה לשלב האחרון: החדר מסומן כהושלם בשרת', { skip }, async () => {
    await start(2);
    const r = await submit(2, 'שלוש');
    assert.equal(r.body.isCorrect, true);
    assert.equal(r.body.roomCompleted, true);
    assert.equal(await progressRow(), true);
    const f = await finish();
    assert.equal(f.status, 200);
    assert.equal(f.body.roomCompleted, true);
    assert.equal(f.body.completedStages, 3);
});

test('שליחה חוזרת של התשובה האחרונה ו-finish חוזר: בלי נקודות כפולות ובלי שורות כפולות', { skip }, async () => {
    // בפעם הראשונה השלב האחרון נפתר אחרי טעות (ציון נמוך). פתרון בלי טעות הוא שיפור שיא אמיתי,
    // ומוסיף רק את ההפרש. מכאן והלאה, אותו ציון שוב לא מוסיף אף נקודה.
    await start(2);
    const improve = await submit(2, 'שלוש');
    assert.equal(improve.body.isCorrect, true);
    const afterImprove = await points();

    await start(2);
    const again = await submit(2, 'שלוש');
    assert.equal(again.body.isCorrect, true);
    assert.equal(again.body.pointsEarned, 0);
    await finish();
    await finish();
    assert.equal(await points(), afterImprove);

    // סך הנקודות = סכום השיאים של שלושת השלבים, ולא יותר
    const [[{ total }]] = await db.query(
        'SELECT COALESCE(SUM(best_score), 0) total FROM player_question_status WHERE user_id = ?', [userId]);
    assert.equal(await points(), Number(total));

    const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM player_progress WHERE user_id = ? AND room_id = ?', [userId, roomId]);
    assert.equal(n, 1);
});

test('מספר חדר לא תקין או חדר שלא קיים', { skip }, async () => {
    assert.equal((await api('/game/room/abc/finish')).status, 400);
    assert.equal((await api('/game/room/999999999/finish')).status, 404);
});
