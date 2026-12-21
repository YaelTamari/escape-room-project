-- =====================================================================
-- מיגרציה 005 — שלב 12א: תשתית לאלמנטים משחקיים (מנעולים, חפצים זזים, מפות, שמע)
-- =====================================================================
-- הוספות בלבד: שום עמודה קיימת לא נמחקת ולא משנה שם, וכל הנתונים הקיימים נשארים.
--
--   א. סוגי אלמנטים חדשים: מרחיבים את ה-enum. הערכים הקיימים (scroll, image, hourglass)
--      נשארים באותו סדר, כך ש-MySQL לא משנה אף שורה קיימת.
--   ב. config: מה שמותר לדפדפן לראות (סוג המנעול, אורך הקוד, סט הסמלים...).
--   ג. secret_content: הקוד והתוכן שנחשף. לעולם לא נשלח לדפדפן לפני אימות בשרת.
--   ד. element_unlocks: מנעול שנפתח נשאר פתוח לאותו שחקן.
--   ה. element_attempts: כל ניסיון פתיחה, בשביל הגבלת 10 ניסיונות בדקה.
-- =====================================================================

-- א. סוגי אלמנטים
ALTER TABLE room_elements
    MODIFY COLUMN element_type ENUM('scroll', 'image', 'hourglass', 'lock', 'movable', 'map', 'audio') NOT NULL;

-- ב+ג. הגדרות גלויות ותוכן סודי
ALTER TABLE room_elements
    ADD COLUMN config JSON NULL DEFAULT NULL,
    ADD COLUMN secret_content JSON NULL DEFAULT NULL;

-- ד. פתיחות שמורות: שורה אחת לכל שחקן ואלמנט
CREATE TABLE element_unlocks (
    user_id     INT NOT NULL,
    element_id  INT NOT NULL,
    unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, element_id),
    CONSTRAINT fk_unlock_user    FOREIGN KEY (user_id)    REFERENCES users (id)         ON DELETE CASCADE,
    CONSTRAINT fk_unlock_element FOREIGN KEY (element_id) REFERENCES room_elements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ה. ניסיונות פתיחה (להגבלת קצב). האינדקס מאפשר לספור מהר "כמה ניסיונות בדקה האחרונה"
CREATE TABLE element_attempts (
    id           INT NOT NULL AUTO_INCREMENT,
    user_id      INT NOT NULL,
    element_id   INT NOT NULL,
    success      TINYINT(1) NOT NULL DEFAULT 0,
    attempted_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    KEY idx_attempts_window (user_id, element_id, attempted_at),
    CONSTRAINT fk_attempt_el_user    FOREIGN KEY (user_id)    REFERENCES users (id)         ON DELETE CASCADE,
    CONSTRAINT fk_attempt_el_element FOREIGN KEY (element_id) REFERENCES room_elements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
