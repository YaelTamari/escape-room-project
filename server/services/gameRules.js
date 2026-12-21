// =====================================================================
// כללי המשחק — פונקציות "טהורות" בלבד (בלי DB ובלי Express)
// =====================================================================
// כל החשבון של המשחק נמצא כאן במקום אחד: ניקוד, זמן ופתיחת שלבים.
// כך קל לקרוא, לבדוק ולשנות כלל בלי לחפש אותו בתוך הבקר (controller).
// =====================================================================

// ---- ניקוד לשלב (החלטה בתוכנית) ----
export const BASE_SCORE = 7;          // ציון בסיס על פתרון נכון
export const HINT_PENALTY = 1;        // רמז 1
export const DEFAULT_SECOND_HINT_COST = 2;   // רמז 2 ("רמז הצלה מתקדם", 12ו). המפתחת יכולה לקבוע 1–5
export const MIN_SECOND_HINT_COST = 1;
export const MAX_SECOND_HINT_COST = 5;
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

// ---- רמזים מדורגים (12ו) ----
// כמה רמזים יש לשאלה: 0, 1 (רק hint_text) או 2 (גם second_hint_text). רמז 2 בלי רמז 1 לא נחשב.
export const availableHints = (question) => {
    if (!String(question?.hint_text || '').trim()) return 0;
    return String(question?.second_hint_text || '').trim() ? 2 : 1;
};

// העלות של רמז 2 לשאלה (ערך לא תקין חוזר לברירת המחדל)
export const secondHintCost = (question) => {
    const cost = Number(question?.second_hint_cost);
    return Number.isInteger(cost) && cost >= MIN_SECOND_HINT_COST && cost <= MAX_SECOND_HINT_COST
        ? cost : DEFAULT_SECOND_HINT_COST;
};

// הניכוי הכולל על רמזים לפי הדרגה שנחשפה: רמז 1 = 1, רמז 2 = עוד second_hint_cost
export const hintPenaltyFor = (hintLevel, cost = DEFAULT_SECOND_HINT_COST) =>
    (hintLevel >= 1 ? HINT_PENALTY : 0) + (hintLevel >= 2 ? cost : 0);

/**
 * לאיזו דרגה הבקשה מעלה את הניסיון. requested: הדרגה שהשחקן ביקש (ברירת מחדל 1, כמו הלקוח הישן).
 * לא יורדים אף פעם, ולא עוברים את מה שקיים. charged = האם נחשף עכשיו רמז חדש (ויורדות נקודות).
 */
export const nextHintLevel = ({ currentLevel = 0, requested = 1, available = 0 }) => {
    const wanted = Math.min(Math.max(0, Math.floor(Number(requested) || 0)), available);
    // אי אפשר לדלג: רמז 2 נחשף רק אחרי רמז 1
    const target = Math.min(wanted, currentLevel + 1);
    const level = Math.max(currentLevel, target);
    return { level, charged: level > currentLevel };
};

// ---- היכל התהילה ----
// כוכבים לחדר: אותם ספים כמו בלקוח (client/src/utils/stars.js)
export const starsFor = (bestTotal, maxTotal) => {
    if (!maxTotal || bestTotal <= 0) return 0;
    const ratio = bestTotal / maxTotal;
    return ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
};

/**
 * הישגים של שחקן מתוך הסטטיסטיקה שלו (תגים דינמיים, בלי טבלה נוספת).
 * rooms: [{ best_total, completed, stage_count, timer_enabled }] · completedStages: סה"כ שלבים שהושלמו
 */
export const playerHonors = (rooms, completedStages = 0) => {
    let completedRooms = 0;
    let totalStars = 0;
    let perfectRooms = 0;
    for (const r of rooms) {
        const stageCount = Number(r.stage_count);
        if (!stageCount || Number(r.completed) < stageCount) continue;      // רק חדרים שהושלמו כולם
        completedRooms += 1;
        const stars = starsFor(Number(r.best_total), stageCount * (r.timer_enabled ? BASE_SCORE + MAX_TIME_BONUS : BASE_SCORE));
        totalStars += stars;
        if (stars === 3) perfectRooms += 1;
    }
    const badges = [];
    if (completedStages >= 1) badges.push({ id: 'first', icon: '🗝️', label: 'פריצה ראשונה' });
    if (completedRooms >= 1) badges.push({ id: 'room', icon: '🚪', label: 'פורץ/ת חדרים' });
    if (completedRooms >= 3) badges.push({ id: 'rooms3', icon: '🏰', label: 'אדון/ת המבוכים' });
    if (perfectRooms >= 1) badges.push({ id: 'perfect', icon: '🌟', label: 'פיצוח מושלם' });
    if (totalStars >= 9) badges.push({ id: 'stars9', icon: '✨', label: 'אספן/ית כוכבים' });
    if (completedStages >= 15) badges.push({ id: 'veteran', icon: '🧭', label: 'חוקר/ת ותיק/ה' });
    return { completedRooms, totalStars, badges };
};

// הציון המקסימלי האפשרי לשלב: 10 עם שעון, 7 בלי
export const maxScoreFor = (timeLimitSeconds) => BASE_SCORE + (timeLimitSeconds ? MAX_TIME_BONUS : 0);

// חישוב הציון. מחזיר גם פירוק, כדי שהלקוח יוכל להציג "בסיס + בונוס" (שלב 9).
export const computeScore = ({ wrongAttempts = 0, hintLevel = 0, secondHintCost: cost = DEFAULT_SECOND_HINT_COST, timeLimitSeconds = null, timeLeftSeconds = null }) => {
    const hintPenalty = hintPenaltyFor(hintLevel, cost);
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
