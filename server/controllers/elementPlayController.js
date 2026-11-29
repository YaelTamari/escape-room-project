import { sendServerError } from '../utils/httpErrors.js';
import { withTransaction } from '../utils/withTransaction.js';
import RoomElement from '../models/roomElementModel.js';
import RoomModel from '../models/roomModel.js';
import GameModel from '../models/gameModel.js';
import { checkRoomPoints } from './gameController.js';
import {
    isCodeCorrect,
    parseJson,
    MAX_FAILED_ATTEMPTS,
    ATTEMPT_WINDOW_SECONDS,
    LOCKOUT_SECONDS
} from '../services/lockRules.js';
import { findStation } from '../services/mapRules.js';

// =====================================================================
// אלמנטים משחקיים בחדר: מנעול קודן (12ב) ותחנות במפה (12ג+12ד)
// ---------------------------------------------------------------------
// הקוד והתוכן הנסתר נמצאים ב-secret_content, ויוצאים מהשרת רק כאן,
// ורק אחרי בדיקה (קוד נכון, הזזת חפץ, או פתיחה קודמת באותו סיבוב).
// =====================================================================

const notFound = (message) => ({ error: { status: 404, body: { success: false, message } } });

// טוען אלמנט מסוג מסוים ומוודא שמותר לשחקן לגשת לחדר שלו (נעילת ניקוד)
const loadElement = async (req, elementId, type, missingMessage) => {
    const element = await RoomElement.findById(elementId);
    if (!element || element.element_type !== type) return notFound(missingMessage);
    const room = await RoomModel.findById(element.room_id);
    const pointsError = await checkRoomPoints(req, room);
    if (pointsError) return { error: pointsError };
    return {
        element,
        config: parseJson(element.config) || {},
        secret: parseJson(element.secret_content) || {}
    };
};

const loadLock = (req, elementId) => loadElement(req, elementId, 'lock', 'המנעול לא נמצא');

// תחנה במפה: האלמנט, התחנה (הגלויה) והחלק הסודי שלה. mode: איזה סוג תחנה מותר בנתיב הזה
const loadStation = async (req, elementId, stationId, modes) => {
    const ctx = await loadElement(req, elementId, 'map', 'המפה לא נמצאה');
    if (ctx.error) return ctx;
    const station = findStation(ctx.config, stationId);
    if (!station || !modes.includes(station.mode)) return notFound('התחנה לא נמצאה במפה');
    return { ...ctx, station, stationSecret: ctx.secret.stations?.[stationId] || {} };
};

// מה שהשחקן מקבל אחרי פתיחת מנעול: רק התוכן שנחשף, אף פעם לא הקוד עצמו
const revealPayload = async (reveal = {}) => ({
    type: reveal.type,
    title: reveal.title || '',
    text: reveal.text || '',
    imageUrl: reveal.type === 'image' ? await RoomElement.getAssetUrl(reveal.asset_id) : null
});

// מה שמתחת לחפץ זז: מגילה, קוד חרוט או X
const underPayload = (under = {}) => ({ type: under.type, title: under.title || '', text: under.text || '' });

/**
 * בדיקת קוד משותפת למנעול רגיל ולתחנה נעולה במפה.
 * stationId: '' למנעול רגיל. הכל רץ בטרנזקציה עם נעילת השחקן, כך שבקשות במקביל לא עוקפות את ההגבלה.
 * מחזיר { status, body } (בלי התוכן; הוא מתווסף אחר כך רק אם נפתח)
 */
const tryCode = (userId, elementId, stationId, attempt, correctCode) => withTransaction(async (conn) => {
    await GameModel.lockUser(conn, userId);

    if (await RoomElement.isUnlocked(conn, userId, elementId, stationId)) {
        return { status: 200, body: { success: true, unlocked: true, alreadyOpen: true } };
    }

    // הגבלה: 10 ניסיונות שגויים בדקה האחרונה → המנגנון נעול ל-60 שניות מהניסיון האחרון
    const { failures, sinceLastMs } = await RoomElement.recentFailures(conn, userId, elementId, ATTEMPT_WINDOW_SECONDS, stationId);
    if (failures >= MAX_FAILED_ATTEMPTS) {
        const retryAfter = Math.max(1, Math.ceil(LOCKOUT_SECONDS - (sinceLastMs || 0) / 1000));
        return {
            status: 429,
            body: { success: false, lockedOut: true, retryAfter, message: `המנגנון נתקע מרוב ניסיונות. נסו שוב בעוד ${retryAfter} שניות.` }
        };
    }

    const correct = isCodeCorrect(attempt, correctCode);
    await RoomElement.logAttempt(conn, userId, elementId, correct, stationId);

    if (!correct) {
        const attemptsLeft = Math.max(0, MAX_FAILED_ATTEMPTS - failures - 1);
        return {
            status: 200,
            body: {
                success: true,
                unlocked: false,
                attemptsLeft,
                message: attemptsLeft > 0
                    ? `הקוד שגוי. המנגנון לא זז (נותרו ${attemptsLeft} ניסיונות בדקה הזו).`
                    : 'הקוד שגוי, והמנגנון ננעל לדקה.'
            }
        };
    }

    await RoomElement.markUnlocked(conn, userId, elementId, stationId);
    return { status: 200, body: { success: true, unlocked: true } };
});

const readCode = (req) => {
    const attempt = Array.isArray(req.body?.code) ? req.body.code.map(String) : null;
    return attempt && attempt.length > 0 && attempt.length <= 10 ? attempt : null;
};

const isOpenNow = (userId, elementId, stationId = '') =>
    withTransaction(conn => RoomElement.isUnlocked(conn, userId, elementId, stationId));

// ---------------------------------------------------------------------
// מנעול קודן רגיל
// POST /game/elements/:elementId/unlock   { code: ['3','7','1'] }
// ---------------------------------------------------------------------
const unlockElement = async (req, res) => {
    const elementId = Number(req.params.elementId);
    const attempt = readCode(req);
    if (!attempt) return res.status(400).json({ success: false, message: 'יש לשלוח קוד' });

    try {
        const ctx = await loadLock(req, elementId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const outcome = await tryCode(req.user.id, elementId, '', attempt, ctx.secret.code);
        if (outcome.body.unlocked) outcome.body.reveal = await revealPayload(ctx.secret.reveal);
        res.status(outcome.status).json(outcome.body);
    } catch (err) {
        sendServerError(res, err);
    }
};

// POST /game/elements/:elementId/open — מנעול שכבר נפתח (בסיבוב הזה): התוכן בלי קוד
const openElement = async (req, res) => {
    const elementId = Number(req.params.elementId);
    try {
        const ctx = await loadLock(req, elementId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);
        if (!(await isOpenNow(req.user.id, elementId))) {
            return res.status(403).json({ success: false, message: 'המנעול עדיין סגור' });
        }
        res.json({ success: true, unlocked: true, reveal: await revealPayload(ctx.secret.reveal) });
    } catch (err) {
        sendServerError(res, err);
    }
};

// ---------------------------------------------------------------------
// תחנות במפה (12ג+12ד)
// ---------------------------------------------------------------------

// POST /game/elements/:elementId/stations/:stationId/reveal — הזזת חפץ: מה שמתחתיו
const revealStation = async (req, res) => {
    const elementId = Number(req.params.elementId);
    const { stationId } = req.params;
    try {
        const ctx = await loadStation(req, elementId, stationId, ['movable']);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        // הזזה תמיד "מצליחה" (אין קוד), אבל נרשמת, כדי שאפשר יהיה לאפס אותה ב"נסה שוב"
        await withTransaction(conn => RoomElement.markUnlocked(conn, req.user.id, elementId, stationId));
        res.json({ success: true, moved: true, under: underPayload(ctx.stationSecret.under) });
    } catch (err) {
        sendServerError(res, err);
    }
};

// POST /game/elements/:elementId/stations/:stationId/unlock   { code } — תחנה נעולה
const unlockStation = async (req, res) => {
    const elementId = Number(req.params.elementId);
    const { stationId } = req.params;
    const attempt = readCode(req);
    if (!attempt) return res.status(400).json({ success: false, message: 'יש לשלוח קוד' });

    try {
        const ctx = await loadStation(req, elementId, stationId, ['locked']);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const outcome = await tryCode(req.user.id, elementId, stationId, attempt, ctx.stationSecret.code);
        if (outcome.body.unlocked) outcome.body.reveal = await revealPayload(ctx.stationSecret.reveal);
        res.status(outcome.status).json(outcome.body);
    } catch (err) {
        sendServerError(res, err);
    }
};

// POST /game/elements/:elementId/stations/:stationId/open — תחנה שכבר נפתחה / הוזזה בסיבוב הזה
const openStation = async (req, res) => {
    const elementId = Number(req.params.elementId);
    const { stationId } = req.params;
    try {
        const ctx = await loadStation(req, elementId, stationId, ['movable', 'locked']);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);
        if (!(await isOpenNow(req.user.id, elementId, stationId))) {
            return res.status(403).json({ success: false, message: 'התחנה עדיין סגורה' });
        }
        if (ctx.station.mode === 'movable') {
            return res.json({ success: true, moved: true, under: underPayload(ctx.stationSecret.under) });
        }
        res.json({ success: true, unlocked: true, reveal: await revealPayload(ctx.stationSecret.reveal) });
    } catch (err) {
        sendServerError(res, err);
    }
};

export default { unlockElement, openElement, revealStation, unlockStation, openStation };
