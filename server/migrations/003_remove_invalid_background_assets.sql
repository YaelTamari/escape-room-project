-- ניקוי שני נכסים שגויים מגלריית הרקעים:
--   5 = 'יער קסום2'   : רשום כרקע, אבל הקובץ לא קיים בדיסק
--   6 = 'scroll_image': רשום כרקע, אבל זה בעצם popup/מגילה.jpg (רקע חלונית המגילה, לא רקע חדר)
-- כל נכס מזוהה גם לפי id וגם לפי הנתיב המדויק, כדי לא למחוק בטעות שום נכס אחר.

CREATE TEMPORARY TABLE invalid_assets AS
    SELECT id FROM assets
    WHERE (id = 5 AND type = 'image' AND file_url = '/assets/images/יער קסום2.jpg')
       OR (id = 6 AND type = 'image' AND file_url = '/assets/popup/מגילה.jpg');

-- 1. ניתוק קישורים. אלמנט מגילה (scroll) מציג רק את element_text, כך שה-asset_id שלו לא בשימוש
UPDATE room_elements SET asset_id = NULL WHERE asset_id IN (SELECT id FROM invalid_assets);

-- (נכון להיום אף חדר לא מפנה אליהם. זו הגנה בלבד)
UPDATE rooms SET bg_image_id = NULL    WHERE bg_image_id    IN (SELECT id FROM invalid_assets);
UPDATE rooms SET cover_image_id = NULL WHERE cover_image_id IN (SELECT id FROM invalid_assets);

-- 2. מחיקת הנכסים עצמם (הקובץ popup/מגילה.jpg נשאר בדיסק, כי הוא עדיין רקע חלונית המגילה)
DELETE FROM assets WHERE id IN (SELECT id FROM invalid_assets);

DROP TEMPORARY TABLE invalid_assets;
