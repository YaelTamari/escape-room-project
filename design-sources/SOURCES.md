# קובצי מקור לעיצוב

התיקייה הזו שומרת את התמונות המקוריות, כדי שאפשר יהיה לבנות מחדש את הנכסים של האתר בכל מחשב.

**הבנייה** (מתיקיית השרת):
- `python scripts/build_ui_icons.py` בונה אייקונים, חפצי תפאורה ורקעים.
- `python scripts/extract_map_assets.py` בונה מפות, אייקוני מפה ותקריב המנעול.

## מבנה

| תיקייה | מה יש בה | לאן זה נבנה |
|---|---|---|
| (שורש) `1.jpg`–`33.jpg`, `מנעול.png` | דפי האיורים של המפה, ומנעול התקריב | `server/public/assets/maps`, `map-icons` |
| `ui-icons/` | אייקוני הממשק | `server/public/assets/ui-icons/<name>.png` |
| `props/` | חפצי התפאורה לחדר הפנס | `server/public/assets/props/<name>.png` |
| `backgrounds/` | רקעים | `server/public/assets/backgrounds/`, וגם `server/seed/curated/` (רקעים ומפות לחדרים המוכנים, עולים לגלריה עם `npm run seed:rooms`) |
| `unused/` | תמונות שהגיעו ועדיין לא בשימוש | — |

## השמות המקוריים (מאיפה הגיע כל קובץ)

| קובץ כאן | השם המקורי | שימוש |
|---|---|---|
| `backgrounds/יער-בלילה.jpg` | `unused/1061512574683839632.jpg` | רקע לחדר "מערת המסתור בהרי יהודה" (`seed/curated/night-forest.webp`) |
| `backgrounds/מפת-ספנים.jpg` | `unused/44.jpg` | רקע לחדר "יומן סוחר התבלינים" (`seed/curated/sailors-map.webp`) |
| `backgrounds/מפת-עולם-מצהיבה.jpg` | `unused/Aged Treasure Map Background Template _ TheCandie_com.jpg` | רקע למפה ולפנס באותו חדר (`seed/curated/aged-world-map.webp`) |
| `ui-icons/מגילה-גיליון.jpg` | `801922277453603640.jpg` | מגילה (חיתוך מדף של כמה איורים) |
| `ui-icons/פנס-תלוי.jpg` | `940759809685940326.jpg` | פנס: מחליף את `פנס.png`, שהיה עם סימן מים |
| `ui-icons/שעון-חול.jpg` | `שעון חול.jpg` | שעון חול |
| `ui-icons/נר.jpg` | `illusday รูปถ่าย ภาพ สินทรัพย์.jpg` | נר ("ללא הגבלת זמן", וגם חפץ בפנס) |
| `ui-icons/טירה.jpg` | `טירה.jpg` | חזרה ללובי, נסיגה למחנה |
| `ui-icons/כוכבים.jpg` | `כוכבים.jpg` | הנקודות שלי |
| `ui-icons/גביע.jpg` | `Trophy Clipart – Gold Award Cup PNG.jpg` | גביע (פודיום, מדריך) |
| `ui-icons/כתר.jpg` | `Realistic 3d Golden Crown, ….jpg` | כתר מעל מקום 1. נבחר כי לכתר השני יש פס סימן מים |
| `ui-icons/מדריך.jpg` | `מדריך.jpg` | ספר: מדריך החוקר |
| `ui-icons/יהלום.jpg` | `diamond.jpg` | יהלום: כרטיסי החדרים, יומן המסע |
| `ui-icons/נצנוצים.jpg` | `Isıltıı✨.jpg` | תגי הישג |
| `ui-icons/תיבה-סגורה.png`, `תמונה-ממוסגרת.png`, `מנעול.png`, `מפה.png`, `רמז.png`, `פח.png`, `דלוק.png`, `כבוי.jpg`, `מיקרופון.png` | (מהסבבים הקודמים) | תיבת כלים, תמונה, מנעול, מפה, רמז, פח, רמקול, מיקרופון |
| `props/ארון.jpg` | `591027151140735813.jpg` | ארון |
| `props/מדף-ספרים.jpg` | `ספרים. about bookshelf, …` | מדף ספרים |
| `props/תיבה.jpg` | `416442296820540955.jpg` | תיבה |
| `props/חלון.jpg` | `949555902690476128.jpg` | חלון. כפתור Google Lens שנצרב בפינה מוחלף בתמונת מראה |
| `props/חבית.jpg` | `חבית.jpg` | חבית |
| `backgrounds/יער-ערפל.jpg` | `floresta nevoeiro.jpg` | רקע הלובי |
| `unused/פנס-עם-סימן-מים.png` | `פנס.png` | הוחלף. יש עליו סימן מים של Adobe Stock |
