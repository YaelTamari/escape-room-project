-- =====================================================================
-- מיגרציה 015 — V2: חיבור שנשמר (refresh token), התחברות עם Google, ואיפוס סיסמה במייל
-- =====================================================================
-- כל השינויים מוסיפים בלבד, ולא נוגעים בנתונים קיימים:
-- * users.password מותר NULL: משתמש שנרשם רק עם Google ואין לו סיסמה (ההתחברות בסיסמה נכשלת אצלו תמיד).
--   כל המשתמשים הקיימים כבר עם סיסמה, ולכן שום ערך לא משתנה.
-- * users.google_sub: המזהה הקבוע של המשתמש אצל Google (claim "sub"). ייחודי, NULL למי שלא חיבר.
-- * users.password_changed_at: מתי הוחלפה הסיסמה (כולל אלפיות שנייה). טוקן גישה שהונפק לפני כן נדחה.
-- * refresh_sessions: חיבור שנשמר, אחד לכל מכשיר. נשמר רק ה-hash של הטוקן, אף פעם לא הטוקן עצמו.
--   family_id: כל הסבבים (rotation) של אותו חיבור. שימוש חוזר בטוקן ישן ← כל המשפחה נחסמת.
-- * password_reset_tokens: קישורי איפוס חד-פעמיים ל-60 דקות. גם כאן רק hash.
-- =====================================================================
-- ב-TiDB, ALTER אחד לא יכול להוסיף עמודה וגם אינדקס עליה ("column does not exist"). לכן כל ALTER עושה דבר אחד.
-- אפשר להריץ שוב גם אחרי ריצה שנעצרה באמצע (scripts/migrationRunner.js):
-- @resumable
ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN google_sub VARCHAR(64) NULL DEFAULT NULL;
ALTER TABLE users ADD COLUMN password_changed_at DATETIME(3) NULL DEFAULT NULL;
ALTER TABLE users ADD UNIQUE INDEX uq_users_google_sub (google_sub);

CREATE TABLE IF NOT EXISTS refresh_sessions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    family_id CHAR(32) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    remember TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    rotated_at DATETIME NULL DEFAULT NULL,
    revoked_at DATETIME NULL DEFAULT NULL,
    user_agent VARCHAR(255) NULL DEFAULT NULL,
    CONSTRAINT uq_refresh_token_hash UNIQUE (token_hash),
    INDEX idx_refresh_user (user_id),
    INDEX idx_refresh_family (family_id),
    CONSTRAINT fk_refresh_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL DEFAULT NULL,
    CONSTRAINT uq_reset_token_hash UNIQUE (token_hash),
    INDEX idx_reset_user (user_id),
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
