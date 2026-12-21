-- =====================================================================
-- מיגרציה 009b — מנגינות האווירה עוברות מ-OGG ל-MP3 (תמיכה ב-Safari וב-iPhone)
-- =====================================================================
-- הקבצים הומרו עם ffmpeg (libmp3lame, VBR q3, 44.1kHz). קובצי ה-OGG נמחקו.
-- ב-DB שכבר הריץ את 009 מעדכנים את הכתובת בנכסים, וגם ב-bed_url של תיבות נגינה קיימות.
-- ב-DB חדש 009 כבר מכניס .mp3, ולכן כאן לא משתנה כלום.
-- =====================================================================
UPDATE assets
SET file_url = REPLACE(file_url, '.ogg', '.mp3')
WHERE category = 'ambient' AND file_url LIKE '/assets/audio/ambient/%.ogg';

UPDATE room_elements
SET config = REPLACE(CAST(config AS CHAR), '.ogg"', '.mp3"')
WHERE element_type = 'audio'
  AND CAST(config AS CHAR) LIKE '%/assets/audio/ambient/ambient-%.ogg%';
