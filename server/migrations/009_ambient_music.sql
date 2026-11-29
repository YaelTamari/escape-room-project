-- =====================================================================
-- מיגרציה 009 — ליטושי 12ג-12ה: מנגינות אווירה (CC0) כמנגינת רקע להקלטה
-- =====================================================================
-- assets.category: תת-סוג אופציונלי לנכס. 'ambient' = מנגינת אווירה שאפשר לנגן מתחת להקלטה
-- בתיבת הנגינה. נכסים קיימים מקבלים NULL ולא משתנים.
-- 4 המנגינות נמצאות ב-public/assets/audio/ambient/, והקרדיטים ב-CREDITS.md שבאותה תיקייה.
-- seedAssets מדלג על תת-תיקיות, ולכן הן נרשמות כאן. ה-INSERT לא מכפיל שורה שכבר קיימת.
-- =====================================================================
ALTER TABLE assets
    ADD COLUMN category VARCHAR(20) NULL DEFAULT NULL;

INSERT INTO assets (type, name, file_url, category)
SELECT 'audio', t.name, t.file_url, 'ambient'
FROM (
    SELECT 'אווירה: חקירה שלא נפתרה' AS name, '/assets/audio/ambient/ambient-unsolved-investigation.mp3' AS file_url
    UNION ALL SELECT 'אווירה: מתח עיקש', '/assets/audio/ambient/ambient-insistent.mp3'
    UNION ALL SELECT 'אווירה: מערה חשוכה', '/assets/audio/ambient/ambient-dark-cavern.mp3'
    UNION ALL SELECT 'אווירה: קתדרלה ביער', '/assets/audio/ambient/ambient-cathedral-forest.mp3'
) AS t
WHERE NOT EXISTS (SELECT 1 FROM assets a WHERE a.file_url = t.file_url);
