-- =====================================================================
-- מיגרציה 007 — שלב 12ג+12ד: מפה אינטראקטיבית עם תחנות
-- =====================================================================
-- הוספות בלבד. המפה עצמה היא אלמנט מסוג 'map' (הערך כבר קיים ב-enum ממיגרציה 005),
-- והתחנות שלה נשמרות ב-config (מה שגלוי) וב-secret_content (מה שמתחת לחפץ, הקוד והתוכן).
--
--   א. element_station_reveals: איזו תחנה במפה השחקן כבר הזיז או פתח בסיבוב הנוכחי.
--      שורה לכל (שחקן, מפה, תחנה). נמחקת בכניסה לחדר וב"נסה שוב", כמו פתיחת מנעול.
--   ב. element_attempts.station_id: ניסיונות פתיחה של תחנה נעולה נספרים לכל תחנה בנפרד.
--      '' (ברירת המחדל) = מנעול רגיל, כך שהשורות הקיימות לא משתנות.
-- =====================================================================

-- א. תחנות שנחשפו
CREATE TABLE element_station_reveals (
    user_id     INT NOT NULL,
    element_id  INT NOT NULL,
    station_id  VARCHAR(16) NOT NULL,
    revealed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, element_id, station_id),
    CONSTRAINT fk_station_user    FOREIGN KEY (user_id)    REFERENCES users (id)         ON DELETE CASCADE,
    CONSTRAINT fk_station_element FOREIGN KEY (element_id) REFERENCES room_elements (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ב. ניסיונות לפי תחנה
ALTER TABLE element_attempts
    ADD COLUMN station_id VARCHAR(16) NOT NULL DEFAULT '',
    ADD KEY idx_attempts_station (user_id, element_id, station_id, attempted_at);
