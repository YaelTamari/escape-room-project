-- 014: הקובץ "עיר קסומה.webp" שונה שמו ל-magicalCity.webp (שם לטיני, בלי רווחים).
-- מעדכנים את הנכס שמצביע עליו, כדי שהגלריה וחדרים שמשתמשים בו לא יקבלו תמונה שבורה.
UPDATE assets
SET file_url = '/assets/images/magicalCity.webp'
WHERE file_url = '/assets/images/עיר קסומה.webp';
