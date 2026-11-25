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

// =====================================================================
// אלמנטים משחקיים בחדר (שלב 12ב): פתיחת מנעול קודן
// ---------------------------------------------------------------------
// הקוד והתוכן הנסתר נמצאים ב-secret_content, ויוצאים מהשרת רק כאן,
// ורק אחרי שהקוד נבדק (או שהשחקן כבר פתח את המנעול בעבר).
// =====================================================================

// טוען אלמנט מסוג מנעול ומוודא שמותר לשחקן לגשת לחדר שלו (נעילת ניקוד)
const loadLock = async (req, elementId) => {
    const element = await RoomElement.findById(elementId);
    if (!element || element.element_type !== 'lock') {
        return { error: { status: 404, body: { success: false, message: 'המנעול לא נמצא' } } };
    }
    const room = await RoomModel.findById(element.room_id);
    const pointsError = await checkRoomPoints(req, room);
    if (pointsError) return { error: pointsError };
    return { element, secret: parseJson(element.secret_content) || {} };
};

// מה שהשחקן מקבל אחרי פתיחה: רק התוכן שנחשף, אף פעם לא הקוד עצמו
const revealPayload = async (secret) => {
    const reveal = secret.reveal || {};
    return {
        type: reveal.type,
        title: reveal.title || '',
        text: reveal.text || '',
        imageUrl: reveal.type === 'image' ? await RoomElement.getAssetUrl(reveal.asset_id) : null
    };
};

// ---------------------------------------------------------------------
// POST /game/elements/:elementId/unlock   { code: ['3','7','1'] }
// ---------------------------------------------------------------------
const unlockElement = async (req, res) => {
    const elementId = Number(req.params.elementId);
    const userId = req.user.id;
    const attempt = Array.isArray(req.body?.code) ? req.body.code.map(String) : null;

    if (!attempt || attempt.length === 0 || attempt.length > 10) {
        return res.status(400).json({ success: false, message: 'יש לשלוח קוד' });
    }

    try {
        const ctx = await loadLock(req, elementId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const outcome = await withTransaction(async (conn) => {
            // אותו "מנעול לשחקן" כמו בשלבים: בקשות במקביל לא עוקפות את הגבלת הניסיונות
            await GameModel.lockUser(conn, userId);

            if (await RoomElement.isUnlocked(conn, userId, elementId)) {
                return { status: 200, body: { success: true, unlocked: true, alreadyOpen: true } };
            }

            // הגבלה: 10 ניסיונות שגויים בדקה האחרונה → המנגנון נעול ל-60 שניות מהניסיון האחרון
            const { failures, sinceLastMs } = await RoomElement.recentFailures(conn, userId, elementId, ATTEMPT_WINDOW_SECONDS);
            if (failures >= MAX_FAILED_ATTEMPTS) {
                const retryAfter = Math.max(1, Math.ceil(LOCKOUT_SECONDS - (sinceLastMs || 0) / 1000));
                return {
                    status: 429,
                    body: {
                        success: false,
                        lockedOut: true,
                        retryAfter,
                        message: `המנגנון נתקע מרוב ניסיונות. נסו שוב בעוד ${retryAfter} שניות.`
                    }
                };
            }

            const correct = isCodeCorrect(attempt, ctx.secret.code);
            await RoomElement.logAttempt(conn, userId, elementId, correct);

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

            await RoomElement.markUnlocked(conn, userId, elementId);
            return { status: 200, body: { success: true, unlocked: true } };
        });

        // התוכן נשלף רק כשהמנעול פתוח
        if (outcome.body.unlocked) outcome.body.reveal = await revealPayload(ctx.secret);
        res.status(outcome.status).json(outcome.body);
    } catch (err) {
        sendServerError(res, err);
    }
};

// ---------------------------------------------------------------------
// POST /game/elements/:elementId/open — מנעול שכבר נפתח: מחזיר את התוכן בלי קוד
// ---------------------------------------------------------------------
const openElement = async (req, res) => {
    const elementId = Number(req.params.elementId);
    try {
        const ctx = await loadLock(req, elementId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const unlocked = await withTransaction(conn => RoomElement.isUnlocked(conn, req.user.id, elementId));
        if (!unlocked) {
            return res.status(403).json({ success: false, message: 'המנעול עדיין סגור' });
        }
        res.json({ success: true, unlocked: true, reveal: await revealPayload(ctx.secret) });
    } catch (err) {
        sendServerError(res, err);
    }
};

export default { unlockElement, openElement };
