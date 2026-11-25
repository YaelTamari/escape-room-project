-- =====================================================================
-- מיגרציה 006 — ליטושי 12א+12ב: שיוך אלמנט לשלב, והשהיית שעון אמיתית
-- =====================================================================
-- הוספות בלבד, עם ברירות מחדל. שום עמודה קיימת לא משתנה.
--
--   א. room_elements.question_id: האלמנט מופיע רק בשלב הזה. NULL = בכל השלבים
--      (ברירת המחדל, כך שכל האלמנטים הקיימים ממשיכים להופיע בכל השלבים).
--      אם השאלה נמחקת, האלמנט לא נמחק איתה: הוא חוזר להופיע בכל השלבים (SET NULL).
--   ב. stage_attempts.paused_at: מתי השחקן לחץ "השהה". NULL = השעון רץ.
--   ג. stage_attempts.paused_ms: כמה זמן (באלפיות שנייה) הניסיון היה מושהה בסך הכל.
--      הזמן שעבר = (עכשיו או רגע ההשהיה) − started_at − paused_ms.
-- =====================================================================

-- א. שיוך לשלב
ALTER TABLE room_elements
    ADD COLUMN question_id INT NULL DEFAULT NULL,
    ADD CONSTRAINT fk_element_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE SET NULL;

-- ב+ג. השהיה
ALTER TABLE stage_attempts
    ADD COLUMN paused_at TIMESTAMP(3) NULL DEFAULT NULL,
    ADD COLUMN paused_ms BIGINT NOT NULL DEFAULT 0;
