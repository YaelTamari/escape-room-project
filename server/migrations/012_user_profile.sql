-- =====================================================================
-- מיגרציה 012 — הרשמה מקצועית ופרופיל משתמש
-- =====================================================================
-- full_name: שם מלא · email: ייחודי, ומשמש גם להתחברות · phone: טלפון (ספרות בלבד, אפשר עם + בהתחלה)
-- למשתמשים קיימים הערכים NULL (תאימות לאחור): הם ממשיכים להתחבר עם שם המשתמש,
-- ויכולים להשלים את הפרטים ב"האזור שלי". אינדקס UNIQUE מתיר כמה NULL.
-- =====================================================================
ALTER TABLE users
    ADD COLUMN full_name VARCHAR(80) NULL DEFAULT NULL,
    ADD COLUMN email VARCHAR(160) NULL DEFAULT NULL,
    ADD COLUMN phone VARCHAR(20) NULL DEFAULT NULL,
    ADD CONSTRAINT uq_users_email UNIQUE (email);
