// =====================================================================
// כללי המשחק — פונקציות "טהורות" בלבד (בלי DB ובלי Express)
// =====================================================================
// כל החשבון של המשחק נמצא כאן במקום אחד: ניקוד, זמן ופתיחת שלבים.
// כך קל לקרוא, לבדוק ולשנות כלל בלי לחפש אותו בתוך הבקר (controller).
// =====================================================================

// ---- ניקוד לשלב (החלטה בתוכנית) ----
export const BASE_SCORE = 7;          // ציון בסיס על פתרון נכון
export const HINT_PENALTY = 1;        // לכל דרגת רמז (דרגה 2 תגיע בשלב 12)
export const WRONG_PENALTY = 2;       // לכל תשובה שגויה באותו ניסיון
export const MIN_SCORE = 1;           // פתרון נכון תמיד שווה לפחות נקודה
export const MAX_TIME_BONUS = 3;      // בונוס זמן מקסימלי (רק בחדר עם שעון חול)

// ---- סובלנות רשת ----
// הבקשה של השחקן לוקחת זמן להגיע לשרת. תשובה שנשלחה ברגע האחרון
// לא נפסלת בגלל עיכוב של עד 2 שניות בדרך.
export const NETWORK_GRACE_MS = 2000;

// הזמן לשלב: הזמן המיוחד של השאלה, ואם אין, ברירת המחדל של החדר.
// בחדר בלי שעון חול אין הגבלת זמן בכלל (null).
export const resolveTimeLimit = (room, question) => {
    if (!room?.timer_enabled) return null;
    return question?.time_limit_seconds || room.timer_seconds || null;
};

// האם הניסיון פג? elapsedMs מחושב ב-DB (ראו gameModel), timeLimit בשניות.
export const isExpired = (elapsedMs, timeLimitSeconds) => {
    if (!timeLimitSeconds) return false;                 // בלי שעון: אף פעם לא פג
    return elapsedMs > timeLimitSeconds * 1000 + NETWORK_GRACE_MS;
};

// כמה שניות שלמות נשארו (לא פחות מ-0). בתוך חלון הסובלנות זה 0.
export const secondsLeft = (elapsedMs, timeLimitSeconds) => {
    if (!timeLimitSeconds) return null;
    return Math.max(0, Math.floor(timeLimitSeconds - elapsedMs / 1000));
};

// הציון המקסימלי האפשרי לשלב: 10 עם שעון, 7 בלי
export const maxScoreFor = (timeLimitSeconds) => BASE_SCORE + (timeLimitSeconds ? MAX_TIME_BONUS : 0);

// חישוב הציון. מחזיר גם פירוק, כדי שהלקוח יוכל להציג "בסיס + בונוס" (שלב 9).
export const computeScore = ({ wrongAttempts = 0, hintLevel = 0, timeLimitSeconds = null, timeLeftSeconds = null }) => {
    const hintPenalty = hintLevel * HINT_PENALTY;
    const wrongPenalty = wrongAttempts * WRONG_PENALTY;
    const base = Math.max(MIN_SCORE, BASE_SCORE - hintPenalty - wrongPenalty);

    // בונוס זמן: round(3 × זמן שנשאר / זמן כולל). בחדר בלי שעון: 0
    const timeBonus = timeLimitSeconds
        ? Math.round(MAX_TIME_BONUS * Math.max(0, timeLeftSeconds ?? 0) / timeLimitSeconds)
        : 0;

    return {
        score: base + timeBonus,
        maxScore: maxScoreFor(timeLimitSeconds),
        breakdown: { base: BASE_SCORE, hintPenalty, wrongPenalty, timeBonus }
    };
};

// מצב השלבים בחדר. stages = שאלות החדר לפי הסדר, עם best_score ו-completed_at של השחקן.
// כלל הפתיחה: השלב הראשון תמיד פתוח, וכל שלב אחר נפתח כשהשלב שלפניו הושלם.
// מנהלות (bypassLocks) רואות את כל השלבים פתוחים, כדי לבדוק כל שלב בחדר.
export const buildStageMap = (stages, { bypassLocks = false } = {}) => {
    const map = stages.map((stage, index) => {
        const previousCompleted = index === 0 || !!stages[index - 1].completed_at;
        return {
            questionId: stage.id,
            stage: index + 1,                       // מספר שלב לתצוגה (מתחיל ב-1)
            bestScore: stage.best_score ?? 0,
            completed: !!stage.completed_at,
            unlocked: bypassLocks || previousCompleted
        };
    });

    // השלב הנוכחי: הראשון שלא הושלם. אם הכל הושלם, השלב האחרון (לשיפור שיא)
    const firstOpen = map.find(s => !s.completed);
    const currentStage = firstOpen ? firstOpen.stage : map.length;
    const roomCompleted = map.length > 0 && map.every(s => s.completed);

    return { stages: map, currentStage, roomCompleted };
};

// השוואת תשובה: בלי רווחים בקצוות ובלי הבדל בין אותיות גדולות לקטנות (כמו קודם)
export const isAnswerCorrect = (playerAnswer, correctAnswer) =>
    String(playerAnswer).trim().toLowerCase() === String(correctAnswer).trim().toLowerCase();
