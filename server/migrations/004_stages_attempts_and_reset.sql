-- =====================================================================
-- מיגרציה 004 — שלב 6: מנגנון שלבים, ניסיונות ושיא אישי
-- =====================================================================
-- מה המיגרציה עושה:
--   א. גיבוי של כל נתוני ההתקדמות והנקודות לפני האיפוס (טבלאות backup_*).
--   ב. הוספת עמודות לשעון החול ולזמן לכל שלב.
--   ג. הוספת עמודות "שיא אישי" לסטטוס של שחקן מול שאלה.
--   ד. טבלה חדשה stage_attempts: כל ניסיון של שחקן בשלב (התחלה, סוף, טעויות, רמזים, ציון).
--   ה. איפוס נתוני ההתקדמות והנקודות הניסיוניים ל-0 (החלטה 1 בתוכנית).
-- כל ההוספות הן ADD COLUMN או CREATE TABLE עם ערכי ברירת מחדל. שום עמודה קיימת לא נמחקת ולא משנה שם.
-- =====================================================================


-- ---------------------------------------------------------------------
-- א. גיבוי לפני איפוס (אפשר לשחזר מהטבלאות האלה אם יהיה צורך)
-- ---------------------------------------------------------------------
CREATE TABLE backup_004_user_points AS
    SELECT id AS user_id, username, points FROM users;

CREATE TABLE backup_004_player_question_status AS
    SELECT * FROM player_question_status;

CREATE TABLE backup_004_player_progress AS
    SELECT * FROM player_progress;


-- ---------------------------------------------------------------------
-- ב. שעון חול וזמן לכל שלב
-- ---------------------------------------------------------------------
-- timer_enabled: האם לחדר יש שעון חול. חדרים קיימים מתחילים בלי (0), כך ששום חדר לא משתנה פתאום.
-- הזמן לכל שלב: timer_seconds הקיים בחדר משמש כברירת מחדל.
ALTER TABLE rooms
    ADD COLUMN timer_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER timer_seconds;

-- זמן מיוחד לשאלה מסוימת. NULL = לפי ברירת המחדל של החדר
ALTER TABLE questions
    ADD COLUMN time_limit_seconds INT NULL DEFAULT NULL AFTER question_order;


-- ---------------------------------------------------------------------
-- ג. שיא אישי לכל שחקן מול כל שאלה (שלב)
-- ---------------------------------------------------------------------
-- best_score:     הציון הגבוה ביותר שהשחקן השיג בשלב (0–10)
-- best_time_left: כמה שניות נשארו בשעון בניסיון של השיא (לשבירת שוויון ולהישגים)
-- completed_at:   מתי השלב הושלם לראשונה (פותח את השלב הבא)
ALTER TABLE player_question_status
    ADD COLUMN best_score INT NOT NULL DEFAULT 0,
    ADD COLUMN best_time_left INT NULL DEFAULT NULL,
    ADD COLUMN completed_at TIMESTAMP NULL DEFAULT NULL;


-- ---------------------------------------------------------------------
-- ד. טבלת ניסיונות: כל פעם ששחקן מתחיל שלב נוצרת שורה חדשה
-- ---------------------------------------------------------------------
-- status:
--   active    = הניסיון רץ עכשיו (השעון פועל)
--   success   = נפתר בזמן
--   failed    = הזמן נגמר
--   abandoned = השחקן התחיל ניסיון חדש באותו שלב בלי לסיים את הקודם
-- time_limit_seconds נשמר בתוך הניסיון עצמו, כך ששינוי הזמן בחדר לא משפיע על ניסיון שכבר רץ.
CREATE TABLE stage_attempts (
    id                 INT NOT NULL AUTO_INCREMENT,
    user_id            INT NOT NULL,
    question_id        INT NOT NULL,
    room_id            INT NOT NULL,
    started_at         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ended_at           TIMESTAMP(3) NULL DEFAULT NULL,
    time_limit_seconds INT NULL DEFAULT NULL,
    wrong_attempts     INT NOT NULL DEFAULT 0,
    hint_level         TINYINT NOT NULL DEFAULT 0,
    status             ENUM('active', 'success', 'failed', 'abandoned') NOT NULL DEFAULT 'active',
    score              INT NULL DEFAULT NULL,
    time_left_seconds  INT NULL DEFAULT NULL,
    PRIMARY KEY (id),
    KEY idx_attempt_lookup (user_id, question_id, status),
    KEY idx_attempt_room (room_id),
    CONSTRAINT fk_attempt_user     FOREIGN KEY (user_id)     REFERENCES users (id)     ON DELETE CASCADE,
    CONSTRAINT fk_attempt_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_room     FOREIGN KEY (room_id)     REFERENCES rooms (id)     ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;


-- ---------------------------------------------------------------------
-- ה. איפוס נתונים ניסיוניים (החלטה 1: סכום השיאים יחושב נקי מאפס)
-- ---------------------------------------------------------------------
DELETE FROM player_question_status;
DELETE FROM player_progress;
UPDATE users SET points = 0;
