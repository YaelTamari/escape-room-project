import { sendServerError } from '../utils/httpErrors.js';
import { withTransaction } from '../utils/withTransaction.js';
import GameModel from '../models/gameModel.js';
import QuestionModel from '../models/questionModel.js';
import User, { ROLES } from '../models/userModel.js';
import RoomModel from '../models/roomModel.js';
import RoomElement from '../models/roomElementModel.js';
import {
    NETWORK_GRACE_MS,
    resolveTimeLimit,
    isExpired,
    secondsLeft,
    maxScoreFor,
    computeScore,
    buildStageMap,
    isAnswerCorrect,
    HINT_PENALTY,
    availableHints,
    secondHintCost,
    hintPenaltyFor,
    nextHintLevel,
    playerHonors
} from '../services/gameRules.js';

// =====================================================================
// בקר המשחק (שלב 8)
// ---------------------------------------------------------------------
// עיקרון: השרת הוא מקור האמת. הדפדפן רק מציג את מה שהשרת קבע:
// מתי השלב התחיל, אם הזמן נגמר, מה הציון, ואם השלב הבא נפתח.
// =====================================================================

const isDeveloper = (req) => req.user.role === ROLES.DEVELOPER;

// בדיקת נעילת חדר לפי ניקוד. מנהלות פטורות (החלטה משלב 3א).
// מחזיר null אם מותר להיכנס, או אובייקט שגיאה 403 עם כמה נקודות חסרות.
export const checkRoomPoints = async (req, room) => {
    if (isDeveloper(req)) return null;

    const required = room.min_points_required || 0;
    if (required <= 0) return null;

    const user = await User.findPublicById(req.user.id);
    const userPoints = user?.points || 0;
    if (userPoints >= required) return null;

    const missingPoints = required - userPoints;
    return {
        status: 403,
        body: {
            success: false,
            locked: true,
            message: `החדר עדיין נעול 🔒 דרושות ${required} נקודות, וחסרות לך ${missingPoints}.`,
            requiredPoints: required,
            userPoints,
            missingPoints
        }
    };
};

// טוען את כל מה שצריך כדי לשחק בשלב אחד, ומוודא שמותר:
// השאלה קיימת, החדר לא נעול לפי ניקוד, והשלב עצמו פתוח (השלב הקודם הושלם).
// מחזיר { error } או { question, room, timeLimit, stageIndex, stageMap }.
const loadStageContext = async (req, questionId) => {
    const question = await QuestionModel.findById(questionId);
    if (!question) {
        return { error: { status: 404, body: { success: false, message: 'השאלה לא נמצאה' } } };
    }

    const room = await RoomModel.findById(question.room_id);
    if (!room) {
        return { error: { status: 404, body: { success: false, message: 'החדר לא נמצא' } } };
    }

    const pointsError = await checkRoomPoints(req, room);
    if (pointsError) return { error: pointsError };

    const stages = await GameModel.getRoomStages(req.user.id, room.id);
    const stageMap = buildStageMap(stages, { bypassLocks: isDeveloper(req) });
    const stageIndex = stageMap.stages.findIndex(s => s.questionId === question.id);
    const stage = stageMap.stages[stageIndex];

    if (!stage?.unlocked) {
        return {
            error: {
                status: 403,
                body: {
                    success: false,
                    stageLocked: true,
                    message: 'השלב הזה עדיין נעול 🔒 צריך לפתור קודם את השלב שלפניו.'
                }
            }
        };
    }

    return { question, room, timeLimit: resolveTimeLimit(room, question), stageIndex, stageMap };
};

// מה שהלקוח מקבל על ניסיון. startedAt ו-serverNow באותה "מערכת שעון" (של ה-DB),
// כך שהלקוח יכול לחשב את ההפרש בין השעון שלו לשעון השרת ולספור לאחור נכון (שלב 9).
// startedAt הוא בדיוק הערך השמור בטבלה, ולכן אחרי רענון הוא זהה לחלוטין.
// serverNow = הזמן ב-DB ברגע הקריאה + כמה זמן עבר מאז ב-Node (עד שליחת התשובה).
// השהיה: startedAt הוא זמן ההתחלה "האפקטיבי" (ההתחלה + כל זמני ההשהיה), כך שהספירה בלקוח
// (serverNow − startedAt) ממשיכה בדיוק מאותה שנייה שבה השחקן עצר.
const attemptPayload = (attempt) => {
    const limit = attempt.time_limit_seconds;
    const serverNow = attempt.db_now_ms + (Date.now() - attempt.read_at);
    return {
        attemptId: attempt.id,
        status: attempt.status,
        startedAt: new Date(attempt.started_ms + (attempt.paused_ms || 0)).toISOString(),
        paused: !!attempt.is_paused,
        serverNow: new Date(serverNow).toISOString(),
        timeLimit: limit,                                  // null = בלי שעון חול
        timerEnabled: !!limit,
        remainingMs: limit ? Math.max(0, limit * 1000 - attempt.elapsed_ms) : null,
        wrongAttempts: attempt.wrong_attempts,
        hintLevel: attempt.hint_level,
        maxScore: maxScoreFor(limit)
    };
};

// מחזיר ניסיון פעיל "חי" לשלב. ניסיון שפג נסגר כ-failed ונפתח חדש.
// משמש את הרמז, ואת submit כשאין ניסיון בכלל: PlayRoom של היום עוד לא קורא ל-/start
// (זה יגיע בשלב 9), ולכן הניסיון נפתח אוטומטית בפעולה הראשונה. כך שום דבר לא נשבר.
const ensureLiveAttempt = async (conn, req, ctx, { hintLevel = 0 } = {}) => {
    let attempt = await GameModel.getLiveActiveAttempt(conn, req.user.id, ctx.question.id, { countPause: true });
    if (attempt && isExpired(attempt.elapsed_ms, attempt.time_limit_seconds)) {
        await GameModel.failAttempt(conn, attempt.id);
        attempt = null;
    }
    if (!attempt) {
        attempt = await GameModel.createAttempt(conn, {
            userId: req.user.id,
            questionId: ctx.question.id,
            roomId: ctx.room.id,
            timeLimitSeconds: ctx.timeLimit,
            hintLevel
        });
    }
    return attempt;
};


// ---------------------------------------------------------------------
// POST /game/room/:roomId/enter
// ---------------------------------------------------------------------
const enterRoom = async (req, res) => {
    const { roomId } = req.params;
    const userId = req.user.id;

    try {
        const roomDetails = await RoomModel.getFullRoomDetails(roomId);
        if (!roomDetails) {
            return res.status(404).json({ success: false, message: "החדר לא נמצא" });
        }

        // נעילה לפי ניקוד: נבדקת בשרת (קודם נבדקה רק בלובי, ואפשר היה לעקוף אותה בכתובת ישירה)
        const room = await RoomModel.findById(roomId);
        const pointsError = await checkRoomPoints(req, room);
        if (pointsError) return res.status(pointsError.status).json(pointsError.body);

        const safeQuestions = await QuestionModel.findSafeByRoom(roomId);
        if (safeQuestions.length === 0) {
            return res.status(400).json({ success: false, message: "בחדר זה עדיין אין שאלות" });
        }

        // מנעולים שנפתחו נשארים פתוחים רק בסיבוב המשחק הנוכחי: כניסה חדשה לחדר נועלת אותם מחדש
        await RoomElement.relockForUser(userId, { roomId });
        const roomElements = await RoomModel.getRoomElements(roomId, userId);
        await GameModel.createProgress(userId, roomId);

        // מצב השלבים של השחקן: שיא, הושלם, נפתח
        const stages = await GameModel.getRoomStages(userId, roomId);
        const { stages: stageMap, currentStage, roomCompleted } =
            buildStageMap(stages, { bypassLocks: isDeveloper(req) });
        const byId = new Map(stageMap.map(s => [s.questionId, s]));

        const questions = safeQuestions.map(q => {
            const s = byId.get(q.id);
            return {
                ...q,                                        // השדות הקיימים נשארים כמו שהם
                stage: s?.stage,
                best_score: s?.bestScore ?? 0,
                completed: !!s?.completed,
                unlocked: !!s?.unlocked,
                max_score: maxScoreFor(resolveTimeLimit(roomDetails, q))
            };
        });

        res.json({
            success: true,
            message: "ברוכים הבאים לחדר הבריחה!",
            gameData: {
                room: roomDetails,
                elements: roomElements,
                questions,
                currentStage,                                // מספר השלב (מתחיל ב-1) שבו כדאי להתחיל
                roomCompleted,
                isDeveloper: isDeveloper(req)
            }
        });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/start
// מתחיל ניסיון בשלב. אם כבר יש ניסיון פעיל שלא פג (למשל אחרי רענון דף),
// מוחזר אותו ניסיון עם started_at המקורי, והשעון לא מתאפס.
// ---------------------------------------------------------------------
const startStage = async (req, res) => {
    const questionId = Number(req.params.questionId);

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const { attempt, resumed, previousTimedOut } = await withTransaction(async (conn) => {
            await GameModel.lockUser(conn, req.user.id);

            // ניסיון מושהה ממשיך כאן מאותה שנייה (ההשהיה מתווספת ל-paused_ms)
            let active = await GameModel.getLiveActiveAttempt(conn, req.user.id, questionId);
            let timedOut = false;

            if (active && isExpired(active.elapsed_ms, active.time_limit_seconds)) {
                // הניסיון הקודם פג בזמן שהשחקן לא היה בדף: נסגר ככישלון, ומתחיל ניסיון חדש
                await GameModel.failAttempt(conn, active.id);
                active = null;
                timedOut = true;
            }

            if (active) return { attempt: active, resumed: true, previousTimedOut: false };

            const created = await GameModel.createAttempt(conn, {
                userId: req.user.id,
                questionId,
                roomId: ctx.room.id,
                timeLimitSeconds: ctx.timeLimit
            });
            return { attempt: created, resumed: false, previousTimedOut: timedOut };
        });

        const payload = attemptPayload(attempt);
        res.json({
            success: true,
            resumed,
            previousTimedOut,
            timeLimit: payload.timeLimit,
            stage: ctx.stageIndex + 1,
            attempt: payload,
            message: resumed ? 'ממשיכים מאיפה שעצרת. השעון לא התאפס ⏳' : 'השלב התחיל. בהצלחה!'
        });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/hint
// ---------------------------------------------------------------------
// body.level (12ו): הדרגה שהשחקן מבקש לחשוף. 1 = רמז ראשון, 2 = רמז הצלה מתקדם,
// 0 = רק להחזיר את מה שכבר נחשף (למשל אחרי רענון). בלי level מתנהג כמו קודם (רמז 1).
// בקשה חוזרת לדרגה שכבר נחשפה לא מורידה שוב נקודות. אי אפשר לדלג לרמז 2 לפני רמז 1.
const requestHint = async (req, res) => {
    const questionId = Number(req.params.questionId);
    const requested = req.body?.level === undefined ? 1 : Number(req.body.level);
    if (![0, 1, 2].includes(requested)) {
        return res.status(400).json({ success: false, message: 'דרגת רמז לא תקינה' });
    }

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const available = availableHints(ctx.question);
        const cost = secondHintCost(ctx.question);

        const result = await withTransaction(async (conn) => {
            await GameModel.lockUser(conn, req.user.id);
            const live = await ensureLiveAttempt(conn, req, ctx);
            const { level, charged } = nextHintLevel({ currentLevel: live.hint_level, requested, available });
            if (charged) {
                await GameModel.raiseHintLevel(conn, live.id, level);
                await GameModel.useHint(req.user.id, questionId, conn);   // העמודה הישנה hint_used
            }
            return { attemptId: live.id, level, charged };
        });

        const hints = [ctx.question.hint_text, ctx.question.second_hint_text].slice(0, result.level);
        res.json({
            success: true,
            hint_text: result.level >= 1 ? ctx.question.hint_text : '',   // השדה הקיים
            hints,                                                       // כל הרמזים שנחשפו עד עכשיו
            hintLevel: result.level,
            maxHintLevel: available,
            charged: result.charged,
            penalty: hintPenaltyFor(result.level, cost),                 // כמה הרמזים מורידים עד עכשיו
            nextHintCost: result.level < available ? (result.level === 0 ? HINT_PENALTY : cost) : null,
            attemptId: result.attemptId
        });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/submit
// עדכון הניסיון, השיא והנקודות קורה בטרנזקציה אחת: או שהכל נשמר, או ששום דבר.
// ---------------------------------------------------------------------
const submitAnswer = async (req, res) => {
    const questionId = Number(req.params.questionId);
    const { player_answer } = req.body;
    const userId = req.user.id;

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const result = await withTransaction(async (conn) => {
            const user = await GameModel.lockUser(conn, userId);

            // תשובה בזמן השהיה: זמן ההשהיה נספר (ראו getLiveActiveAttempt)
            let attempt = await GameModel.getLiveActiveAttempt(conn, userId, questionId, { countPause: true });

            // 1. הזמן עבר (כולל 2 שניות סובלנות רשת): הניסיון נכשל, 0 נקודות, השיא נשמר
            if (attempt && isExpired(attempt.elapsed_ms, attempt.time_limit_seconds)) {
                await GameModel.failAttempt(conn, attempt.id);
                return { kind: 'timeout', attempt };
            }

            // תאימות לאחור: אין ניסיון פעיל (PlayRoom עוד לא קורא ל-/start), אז פותחים אחד עכשיו
            if (!attempt) attempt = await ensureLiveAttempt(conn, req, ctx);

            // 2. תשובה שגויה: עוד טעות בניסיון הזה (וגם בעמודה הישנה, בשביל תאימות)
            if (!isAnswerCorrect(player_answer, ctx.question.correct_answer)) {
                await GameModel.addWrongAttempt(conn, attempt.id);
                await GameModel.logWrongAttempt(userId, questionId, conn);
                return { kind: 'wrong', attempt, wrongAttempts: attempt.wrong_attempts + 1 };
            }

            // 3. תשובה נכונה: ציון לפי הנוסחה
            const limit = attempt.time_limit_seconds;
            const timeLeft = secondsLeft(attempt.elapsed_ms, limit);
            const { score, maxScore, breakdown } = computeScore({
                wrongAttempts: attempt.wrong_attempts,
                hintLevel: attempt.hint_level,
                secondHintCost: secondHintCost(ctx.question),
                timeLimitSeconds: limit,
                timeLeftSeconds: timeLeft
            });
            await GameModel.completeAttempt(conn, attempt.id, { score, timeLeftSeconds: timeLeft });

            // שיא אישי: נועלים את השורה, משווים, ושומרים רק אם השתפר
            const status = await GameModel.getStatusForUpdate(conn, userId, questionId);
            const previousBest = status?.best_score ?? 0;
            const firstCompletion = !status?.completed_at;
            const improved = score > previousBest;
            const delta = improved ? score - previousBest : 0;

            // best_time_left: מתעדכן עם השיא, או בשוויון ציון כשנשאר יותר זמן
            const oldTimeLeft = status?.best_time_left ?? null;
            const betterTime = timeLeft !== null && (oldTimeLeft === null || timeLeft > oldTimeLeft);
            const bestTimeLeft = improved || (score === previousBest && betterTime) ? timeLeft : oldTimeLeft;

            await GameModel.saveBestScore(conn, userId, questionId, {
                bestScore: Math.max(score, previousBest),
                bestTimeLeft
            });

            // סך הנקודות = סכום השיאים: מוסיפים רק את ההפרש, כך שאי אפשר "לחוות" נקודות
            if (delta > 0) await GameModel.updateUserPoints(userId, delta, conn);

            // השלב הבא והאם כל החדר פוצח (נקרא באותה טרנזקציה, אחרי העדכון)
            const stages = await GameModel.getRoomStages(userId, ctx.room.id, conn);
            const after = buildStageMap(stages, { bypassLocks: isDeveloper(req) });
            const next = after.stages[ctx.stageIndex + 1];
            if (after.roomCompleted) await GameModel.completeRoom(userId, ctx.room.id, conn);

            return {
                kind: 'correct',
                score, maxScore, breakdown, timeLeft,
                previousBest, improved, delta, firstCompletion,
                bestScore: Math.max(score, previousBest),
                nextUnlocked: !!next,
                nextQuestionId: next?.questionId ?? null,
                roomCompleted: after.roomCompleted,
                totalPoints: (user?.points || 0) + delta
            };
        });

        if (result.kind === 'timeout') {
            return res.json({
                success: true,
                isCorrect: false,
                timedOut: true,
                status: 'failed',
                score: 0,
                pointsEarned: 0,
                message: '⌛ החול אזל! הניסיון נכשל (0 נקודות), והשיא הקודם שלך נשמר. אפשר לנסות שוב.'
            });
        }

        if (result.kind === 'wrong') {
            return res.json({
                success: true,
                isCorrect: false,
                message: `תשובה שגויה! זהו ניסיון כושל מספר ${result.wrongAttempts}. הניקוד לשלב יורד.`,
                wrongAttempts: result.wrongAttempts
            });
        }

        res.json({
            success: true,
            isCorrect: true,
            message: buildSuccessMessage(result),
            pointsEarned: result.delta,           // השדה הקיים: כמה נקודות נוספו בפועל ל-users.points
            score: result.score,
            maxScore: result.maxScore,
            breakdown: result.breakdown,
            timeLeft: result.timeLeft,
            bestScore: result.bestScore,
            previousBest: result.previousBest,
            improved: result.improved,
            firstCompletion: result.firstCompletion,
            nextUnlocked: result.nextUnlocked,
            nextQuestionId: result.nextQuestionId,
            roomCompleted: result.roomCompleted,
            totalPoints: result.totalPoints
        });
    } catch (err) {
        sendServerError(res, err);
    }
};

// הודעת ההצלחה מוצגת היום במודל של PlayRoom, ולכן היא מסבירה את הציון במילים
const buildSuccessMessage = ({ score, maxScore, breakdown, previousBest, improved, delta, firstCompletion }) => {
    const details = [];
    if (breakdown.wrongPenalty) details.push(`טעויות: −${breakdown.wrongPenalty}`);
    if (breakdown.hintPenalty) details.push(`רמזים: −${breakdown.hintPenalty}`);
    if (breakdown.timeBonus) details.push(`בונוס זמן: +${breakdown.timeBonus}`);
    const detailText = details.length ? ` (${details.join(', ')})` : '';

    if (firstCompletion) {
        return `כל הכבוד! תשובה נכונה! ציון השלב: ${score} מתוך ${maxScore}${detailText}. הרווחת ${delta} נקודות.`;
    }
    if (improved) {
        return `שיא חדש! ${score} מתוך ${maxScore}${detailText}, במקום ${previousBest}. נוספו ${delta} נקודות.`;
    }
    return `תשובה נכונה! ציון: ${score} מתוך ${maxScore}${detailText}. השיא שלך (${previousBest}) נשמר, ולכן לא נוספו נקודות.`;
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/pause
// "השהה וחזור": מקפיא את שעון החול בשרת. בחזרה (/start) הזמן ממשיך מאותה שנייה.
// ---------------------------------------------------------------------
const pauseStage = async (req, res) => {
    const questionId = Number(req.params.questionId);

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const outcome = await withTransaction(async (conn) => {
            await GameModel.lockUser(conn, req.user.id);
            const attempt = await GameModel.getActiveAttempt(conn, req.user.id, questionId);

            // אין ניסיון פעיל (השלב כבר נגמר): אין מה להשהות
            if (!attempt) return { paused: false };

            // הזמן כבר נגמר לפני הלחיצה: הניסיון נכשל, כמו בכל פעולה אחרת
            if (isExpired(attempt.elapsed_ms, attempt.time_limit_seconds)) {
                await GameModel.failAttempt(conn, attempt.id);
                return { paused: false, expired: true };
            }

            return { paused: true, attempt: await GameModel.pauseAttempt(conn, attempt.id) };
        });

        res.json({
            success: true,
            paused: outcome.paused,
            expired: !!outcome.expired,
            attempt: outcome.attempt ? attemptPayload(outcome.attempt) : null,
            message: outcome.paused ? 'השעון נעצר. כשתחזרו, החול ימשיך מאותה שנייה ⏸️' : 'אין שלב פעיל להשהות'
        });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/relock
// "נסה שוב": המנעולים של השלב הזה (וגם אלה שמופיעים בכל השלבים) ננעלים מחדש
// ---------------------------------------------------------------------
const relockStage = async (req, res) => {
    const questionId = Number(req.params.questionId);

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const relocked = await RoomElement.relockForUser(req.user.id, { roomId: ctx.room.id, questionId });
        res.json({ success: true, relocked });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/question/:questionId/timeout
// הלקוח מדווח שהחול אזל. השרת לא סומך על זה: הוא בודק בעצמו שהזמן באמת נגמר.
// ---------------------------------------------------------------------
const reportTimeout = async (req, res) => {
    const questionId = Number(req.params.questionId);

    try {
        const ctx = await loadStageContext(req, questionId);
        if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);

        const outcome = await withTransaction(async (conn) => {
            await GameModel.lockUser(conn, req.user.id);
            const attempt = await GameModel.getActiveAttempt(conn, req.user.id, questionId);

            // אין ניסיון פעיל (למשל דיווח כפול): מחזירים את מצב הניסיון האחרון, בלי שגיאה
            if (!attempt) {
                const last = await GameModel.getLastAttempt(conn, req.user.id, questionId);
                return { status: 200, body: { success: true, alreadyClosed: true, status: last?.status ?? 'none' } };
            }

            if (!attempt.time_limit_seconds) {
                return { status: 400, body: { success: false, message: 'בשלב הזה אין שעון חול, אז הזמן לא יכול להיגמר' } };
            }

            // מקבלים את הדיווח רק אם נשארו לכל היותר 2 שניות (הבדל שעונים בין הדפדפן לשרת)
            const remainingMs = attempt.time_limit_seconds * 1000 - attempt.elapsed_ms;
            if (remainingMs > NETWORK_GRACE_MS) {
                return {
                    status: 409,
                    body: { success: false, message: 'הזמן עוד לא נגמר לפי השרת', attempt: attemptPayload(attempt) }
                };
            }

            await GameModel.failAttempt(conn, attempt.id);
            return {
                status: 200,
                body: {
                    success: true,
                    status: 'failed',
                    score: 0,
                    message: '⌛ החול אזל! הניסיון נכשל, והשיא הקודם שלך נשמר.'
                }
            };
        });

        res.status(outcome.status).json(outcome.body);
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// POST /game/room/:roomId/finish
// "סיום חדר" לא מאמין ללקוח: השרת בודק בעצמו שכל השלבים נפתרו (completed_at לכל שאלה).
// בדרך כלל אין בו צורך, כי החדר כבר מסומן כהושלם בטרנזקציה של התשובה הנכונה האחרונה (submitAnswer).
// כאן הוא רק מחזיר את המצב האמיתי, ומסמן (שוב, בלי כפילות) אם הכול באמת נפתר. נקודות לא ניתנות כאן.
// ---------------------------------------------------------------------
const finishRoom = async (req, res) => {
    const roomId = Number(req.params.roomId);
    const userId = req.user.id;

    if (!Number.isInteger(roomId) || roomId <= 0) {
        return res.status(400).json({ success: false, message: 'מספר חדר לא תקין' });
    }

    try {
        const room = await RoomModel.findById(roomId);
        if (!room) return res.status(404).json({ success: false, message: 'החדר לא נמצא' });

        const state = await withTransaction(async (conn) => {
            const stages = await GameModel.getRoomStages(userId, roomId, conn);
            // bypassLocks משפיע רק על "נפתח", לא על "הושלם": גם מנהלת צריכה לפתור כל שלב
            const map = buildStageMap(stages, { bypassLocks: isDeveloper(req) });
            if (map.roomCompleted) await GameModel.completeRoom(userId, roomId, conn);
            return map;
        });

        const completedStages = state.stages.filter(s => s.completed).length;
        const body = {
            roomCompleted: state.roomCompleted,
            completedStages,
            totalStages: state.stages.length,
            currentStage: state.currentStage
        };

        if (!state.roomCompleted) {
            return res.status(409).json({
                success: false,
                ...body,
                message: state.stages.length === 0
                    ? 'בחדר זה עדיין אין שלבים.'
                    : `החדר עוד לא הושלם: נפתרו ${completedStages} מתוך ${state.stages.length} שלבים.`
            });
        }

        res.json({ success: true, ...body, message: 'כל הכבוד! החדר הושלם.' });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// GET /game/progress — התקדמות בכל החדרים (בשביל הלובי, שלב 10)
// ---------------------------------------------------------------------
const getProgress = async (req, res) => {
    try {
        const developer = isDeveloper(req);
        const [rows, user] = await Promise.all([
            GameModel.getAllRoomsProgress(req.user.id),
            User.findPublicById(req.user.id)
        ]);
        const points = user?.points || 0;

        // השאילתה מחזירה שורה לכל שאלה. מקבצים לפי חדר, בלי לשנות את הסדר
        const rooms = new Map();
        for (const row of rows) {
            if (!rooms.has(row.room_id)) rooms.set(row.room_id, { room: row, questions: [] });
            if (row.id) rooms.get(row.room_id).questions.push(row);
        }

        const result = [...rooms.values()].map(({ room, questions }) => {
            const { stages, currentStage, roomCompleted } = buildStageMap(questions, { bypassLocks: developer });
            const requiredPoints = room.min_points_required || 0;
            const locked = !developer && points < requiredPoints;
            const maxTotal = questions.reduce((sum, q) => sum + maxScoreFor(resolveTimeLimit(room, q)), 0);

            return {
                roomId: room.room_id,
                title: room.title,
                timerEnabled: !!room.timer_enabled,
                requiredPoints,
                locked,
                missingPoints: locked ? requiredPoints - points : 0,
                totalStages: stages.length,
                completedStages: stages.filter(s => s.completed).length,
                bestTotal: stages.reduce((sum, s) => sum + s.bestScore, 0),
                maxTotal,
                currentStage,
                roomCompleted,
                stages
            };
        });

        res.json({ success: true, points, isDeveloper: developer, rooms: result });
    } catch (err) {
        sendServerError(res, err);
    }
};


// ---------------------------------------------------------------------
// GET /game/leaderboard — 10 המובילים + המיקום שלי. מנהלות מוסתרות.
// ---------------------------------------------------------------------
const getLeaderboard = async (req, res) => {
    try {
        const developer = isDeveloper(req);
        const [rows, me] = await Promise.all([
            User.getLeaderboard(10),
            developer ? null : User.getPlayerRank(req.user.id)
        ]);

        // חדרים שהושלמו, כוכבים ותגים: שאילתה אחת לכל השחקנים בטבלה (וגם לשחקן המחובר)
        const ids = [...new Set([...rows.map(r => r.id), ...(developer ? [] : [req.user.id])])];
        const stats = await User.getRoomStatsForUsers(ids);
        const honorsFor = (userId, completedStages) =>
            playerHonors(stats.filter(s => s.user_id === userId), completedStages);

        // מקום בטבלה: בשוויון נקודות אותו מקום (1, 2, 2, 4...)
        const leaders = rows.map(row => ({
            rank: 1 + rows.filter(other => other.points > row.points).length,
            username: row.username,
            points: row.points,
            completedStages: Number(row.completed_stages),
            ...honorsFor(row.id, Number(row.completed_stages)),
            isMe: row.id === req.user.id
        }));

        let meEntry = null;
        if (me) {
            const myStages = stats.filter(s => s.user_id === req.user.id).reduce((sum, s) => sum + Number(s.completed), 0);
            meEntry = {
                rank: Number(me.player_rank), points: me.points, totalPlayers: Number(me.total_players),
                completedStages: myStages, ...honorsFor(req.user.id, myStages)
            };
        }

        res.json({
            success: true,
            leaders,
            me: meEntry,
            hiddenAsDeveloper: developer
        });
    } catch (err) {
        sendServerError(res, err);
    }
};

export default {
    enterRoom,
    startStage,
    requestHint,
    submitAnswer,
    reportTimeout,
    pauseStage,
    relockStage,
    finishRoom,
    getProgress,
    getLeaderboard
};
