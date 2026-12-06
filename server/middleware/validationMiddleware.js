// גבולות זמן לשלב (בשניות): מ-10 שניות ועד שעתיים
const MIN_STAGE_SECONDS = 10;
const MAX_STAGE_SECONDS = 7200;
const DEFAULT_STAGE_SECONDS = 900; // 15 דקות, כשהשעון כבוי (העמודה בטבלה חובה)

// ממיר ערכים כמו true / "true" / 1 / "1" / "on" לבוליאני אמיתי
const toBoolean = (value) => value === true || value === 1 || ['1', 'true', 'on'].includes(String(value).toLowerCase());

const isValidStageSeconds = (value) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= MIN_STAGE_SECONDS && n <= MAX_STAGE_SECONDS;
};

const validateAnswerSubmit = (req, res, next) => {
    const { player_answer } = req.body;

    if (player_answer === undefined || player_answer === null || player_answer.toString().trim() === '') {
        return res.status(400).json({ success: false, message: "אי אפשר לשלוח תשובה ריקה!" });
    }

    next();
};

const validateQuestionInput = (req, res, next) => {
    const { question_text, correct_answer, time_limit_seconds } = req.body;

    if (!question_text || question_text.trim() === '') {
        return res.status(400).json({ success: false, message: "השאלה לא יכולה להיות ריקה" });
    }

    if (!correct_answer || correct_answer.trim() === '') {
        return res.status(400).json({ success: false, message: "חובה לספק תשובה נכונה לשאלה" });
    }

    // רמז שני (12ו): אופציונלי, ורק אם יש רמז ראשון. העלות בין 1 ל-5 (ברירת מחדל 2)
    const hint1 = String(req.body.hint_text || '').trim();
    const hint2 = String(req.body.second_hint_text || '').trim();
    if (hint2 && !hint1) {
        return res.status(400).json({ success: false, message: "רמז שני אפשרי רק כשיש גם רמז ראשון" });
    }
    if (hint2.length > 1000) {
        return res.status(400).json({ success: false, message: "הרמז השני ארוך מדי (עד 1000 תווים)" });
    }
    req.body.second_hint_text = hint2 || null;
    const cost = req.body.second_hint_cost;
    if (cost === undefined || cost === null || cost === '') {
        req.body.second_hint_cost = 2;
    } else if (!Number.isInteger(Number(cost)) || Number(cost) < 1 || Number(cost) > 5) {
        return res.status(400).json({ success: false, message: "עלות הרמז השני צריכה להיות בין 1 ל-5 נקודות" });
    } else {
        req.body.second_hint_cost = Number(cost);
    }

    // זמן מיוחד לשלב: אופציונלי. ריק = לפי ברירת המחדל של החדר
    if (time_limit_seconds === undefined || time_limit_seconds === null || time_limit_seconds === '') {
        req.body.time_limit_seconds = null;
    } else if (!isValidStageSeconds(time_limit_seconds)) {
        return res.status(400).json({ success: false, message: "הזמן לשלב חייב להיות בין 10 שניות לשעתיים" });
    } else {
        req.body.time_limit_seconds = Number(time_limit_seconds);
    }

    next();
};

const validateRoomInput = (req, res, next) => {
    const { title, timer_seconds, difficulty_level, min_points_required } = req.body;

    if (!title || title.trim() === '') {
        return res.status(400).json({ success: false, message: "חובה לספק כותרת לחדר" });
    }

    // שעון החול: הזמן לכל שלב נבדק רק כשהשעון מופעל
    const timerEnabled = toBoolean(req.body.timer_enabled);
    req.body.timer_enabled = timerEnabled;

    if (timerEnabled) {
        if (!isValidStageSeconds(timer_seconds)) {
            return res.status(400).json({ success: false, message: "הזמן לכל שלב חייב להיות בין 10 שניות לשעתיים" });
        }
        req.body.timer_seconds = Number(timer_seconds);
    } else if (!isValidStageSeconds(timer_seconds)) {
        req.body.timer_seconds = DEFAULT_STAGE_SECONDS;
    }

    if (difficulty_level && (isNaN(difficulty_level) || difficulty_level < 1 || difficulty_level > 5)) {
        return res.status(400).json({ success: false, message: "רמת הקושי צריכה להיות בין 1 ל-5" });
    }

    if (min_points_required && (isNaN(min_points_required) || min_points_required < 0)) {
         return res.status(400).json({ success: false, message: "מינימום נקודות חייב להיות מספר חיובי או 0" });
    }

    next();
};

// מוודא שמזהים בכתובת (למשל :questionId) הם מספר שלם חיובי, לפני שפונים ל-DB
const validateIdParams = (...names) => (req, res, next) => {
    for (const name of names) {
        const n = Number(req.params[name]);
        if (!Number.isInteger(n) || n <= 0) {
            return res.status(400).json({ success: false, message: 'מזהה לא תקין בכתובת' });
        }
    }
    next();
};

export default {
    validateIdParams,
    validateRoomInput,
    validateQuestionInput,
    validateAnswerSubmit
};
