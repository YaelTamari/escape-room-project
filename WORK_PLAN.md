# תוכנית עבודה: שדרוג מקצועי לחדר הבריחה

**תאריך:** 2026-11-23
**Branch:** `feature/escape-room-upgrade`
**סטטוס:** בביצוע (שלב 2 הושלם, הבא: שלב 3)


## מטרה
לשדרג את האתר למוצר שמרגיש אמיתי: הרשמה שבה השרת קובע מי מנהל, העלאת תמונות רקע, מגילות דינמיות עם פונט עתיק, ושעון חול שמניע מנגנון של שלבים נפתחים, שיא אישי ונעילת חדרים לפי ניקוד. העיצוב הכהה-זהב והקונספט נשארים כמו שהם.

## החלטות שהתקבלו
- **תפקידים:** כל נרשם הוא `player`. השרת מזהה מנהלים לפי `users.role` ב-DB.
- **אבטחה:** מבצעים הכל: bcrypt עם מיגרציה עצלה, `JWT_SECRET` ב-`.env`, הוצאת `.env` מ-Git, הגנת נתיבים ובדיקת בעלות.
- **פונטים:** `Bona Nova` לכותרת המגילה ו-`Bellefair` לגוף הטקסט, בצבע דיו `#2c1810` עם שקיפות קלה. המגילות נשארות רק לחידות ולסיפור.
- **שלב = שאלה.** לכל שאלה שעון חול משלה. סיום בזמן פותח את השאלה הבאה בחדר.
- **ניקוד לשלב (מקסימום 10):** בסיס 7 − 1 על שימוש ברמז − 2 על כל תשובה שגויה (מינימום 1 על פתרון נכון) + בונוס זמן `round(3 × זמן שנשאר / זמן כולל)`.
- **שיא אישי:** אפשר לשחק שוב בכל שלב שנפתח. נשמר רק הציון הגבוה. **סך הנקודות של שחקן = סכום השיאים** (שיפור שיא מוסיף רק את ההפרש, כך שאי אפשר "לחוות" נקודות).
- **זמן נגמר:** הניסיון נכשל ומקבל 0 נקודות (השיא הקודם נשמר), השלב הבא נשאר נעול, וקופצת חלונית מעוצבת (לא מגילה) עם "נסה שוב" / "חזרה לכל החדרים".
- **נעילת חדרים:** `min_points_required` (ברירת מחדל 0). חדר זמין מוצג מואר, חדר נעול מוצג מעומעם עם מנעול ו"דרושות X, חסרות לך Y". **השרת מאמת** את זה בכניסה.
- **כרטיס חדר בלובי:** שורת מפתחות/מנעולים לכל שלב + מונה `X/N`. לחיצה על "כניסה" מובילה לשלב הפתוח המתקדם ביותר, ולחיצה על מפתח של שלב קודם נכנסת אליו לשיפור שיא. אחרי השלמת כל השלבים הכרטיס מקבל חותמת **"פוצח"**.
- **תוספות שנבחרו:** מסך סיום וטבלת מובילים, ניקוי קוד, ואלמנטים משחקיים (מנעול קומבינציה, רמזים בדרגות, הישגים).

## מה מצאתי בסריקה
- ניתוב אחרי התחברות לפי תפקיד **כבר קיים** ב-`Login.jsx`. הבעיה היא ב-`Register.jsx` (שולח `role`) וב-`authController.register` (רשימת מנהלות עם **סיסמאות גלויות בקוד**).
- סיסמאות נשמרות כטקסט גלוי. `bcrypt` מותקן ולא בשימוש.
- `JWT_SECRET` קבוע בקוד בשני קבצים. `server/.env` נמצא ב-Git ואין `.gitignore` לשרת.
- `roomElementRoutes` בלי הגנה, ו-`roomElementApi.js` לא שולח טוקן. אין בדיקת בעלות על עריכה/מחיקה.
- `timer_seconds` נשמר בחדר אבל **`PlayRoom.jsx` לא משתמש בו**. בדיקת `min_points` קיימת רק בלקוח (`Lobby.jsx`).
- המגילה: `background-size:100% 100%` ו-padding קבוע ב-`.scrollPopupContent` (`PlayRoom.module.css`), ול-`.message` במודל אין `overflow-wrap` ואין גובה מקסימלי.
- `player_question_status` שומר מצב מצטבר אחד לכל משתמש ושאלה. **אין מעקב לפי ניסיון**, ולכן צריך טבלה חדשה.
- `User.getTopPlayers` קיים ואין לו נתיב. `t.css` לא בשימוש. `elementApi.js` ו-`roomElementApi.js` כפולים. `localhost:5000` כתוב ידנית בהרבה קבצים.

## תוכנית עבודה בשלבים

### שלב 0 — הכנה
`git status`, יצירת branch, יצירת `WORK_PLAN.md`, יצירת `server/migrations/` (קובצי SQL ממוספרים) וסקריפטים `dev`/`migrate` ב-`server/package.json`.
**בדיקה:** הכל עולה כמו קודם.

### שלב 1 — הרשמה כשחקן, השרת מזהה מנהלים
- `authController.register` תמיד יוצר `player`, ומוחקים את `ALLOWED_DEVELOPERS`. מוחקים את ה-select מ-`Register.jsx` ואת `role` מ-`authApi`. אחרי הרשמה מנתבים ל-`/lobby`.
- מוחקים את הקוד המוער הישן ב-Login/Register.
**בדיקה:** הרשמה מגיעה ללובי. שליחת `role:'developer'` ידנית יוצרת שחקן. מנהלת מתחברת ומגיעה ל-`/developer`.

### שלב 2 — אבטחה
- `server/config/auth.js` (קורא את `JWT_SECRET` מ-env). bcrypt עם מיגרציה עצלה בהתחברות.
- `server/.gitignore`, `git rm --cached server/.env`, `.env.example`.
- `verifyToken`/`restrictTo('developer')` על POST/DELETE של אלמנטים. `roomElementApi` עובר ל-`apiClient`.
- בדיקת `creator_id` בעדכון/מחיקה של חדר, שאלה ואלמנט. השרת לא מחזיר `err.message` גולמי. `express-rate-limit` על login. `apiClient` מנתק ומפנה ל-login כשמתקבל 401.
**בדיקה:** משתמשים ישנים וחדשים מתחברים, וניהול אלמנטים עובד.

### שלב 3 — ניקוי קוד (תשתית לשלבים הבאים)
- `client/.env` עם `VITE_API_URL`, קובץ `src/config.js` ופונקציה `assetUrl(path)` אחת במקום `encodeURI('http://localhost:5000'+…)` בכל הקבצים.
- מחיקת `t.css`, איחוד `elementApi`/`roomElementApi`, middleware שגיאות מרכזי ב-Express. הפונטים נטענים ב-`index.html` ולא ב-`@import`.
**בדיקה:** כל העמודים נטענים, ותמונות ושמע מוצגים.

### שלב 4 — העלאת תמונת רקע
- `multer` (חבילה חדשה). נתיב `POST /api/assets/upload` למנהלים בלבד, ששומר ב-`server/public/assets/images/uploads/` בשם בטוח `timestamp-random.ext` (השם המקורי נשמר ב-`assets.name`). מותר רק jpg/png/webp עד 5MB. הנתיב רושם שורה בטבלת `assets` (`type='image'`) ומחזיר `{id,name,file_url}`.
- **כל הקוד הקיים** (`bg_image_id`, JOIN-ים, לובי, משחק) ממשיך לעבוד בלי שינוי.
- ב-`RoomForm.jsx`: כפתור "העלה תמונה משלי", תצוגה מקדימה, ובחירה אוטומטית אחרי ההעלאה. `apiClient` תומך ב-FormData.
- איחוד `cover_image_url` בין `getAllRooms` ל-`findByCreator`.
**בדיקה:** חדר עם תמונה שהועלתה מוצג בלובי, בדשבורד וברקע המשחק. גם עריכה עובדת.

### שלב 5 — מגילות דינמיות ופונטים
- רכיב חדש `components/ScrollPopup/` (גליל עליון, גוף נמתח, גליל תחתון) במקום ה-div ב-`handleElementClick`.
- הגובה נקבע לפי התוכן, `overflow-wrap:anywhere`, `white-space:pre-line`, `max-height:80vh` עם גלילה פנימית מעוצבת, ופונט ב-`clamp()`. אנימציית פריסה.
- `Bona Nova` לכותרת ו-`Bellefair` לגוף, בצבע `rgba(44,24,16,.9)`.
**בדיקה:** מילה אחת, פסקה ו-2000 תווים, בדסקטופ ובמובייל.

### שלב 6 — מיגרציית DB למנגנון השלבים
- `rooms.timer_enabled TINYINT DEFAULT 0`. ה-`timer_seconds` הקיים משמש כ**זמן ברירת מחדל לכל שלב**.
- `questions.time_limit_seconds INT NULL` (דורס את ברירת המחדל של החדר).
- `player_question_status`: הוספת `best_score INT DEFAULT 0`, `best_time_left INT NULL`, `completed_at`.
- טבלה חדשה `stage_attempts` (`id, user_id, question_id, room_id, started_at, ended_at, wrong_attempts, hint_level, status ENUM('active','success','failed'), score`).
- עדכון נקודות קיימות לפי שאלה פתוחה 1.

### שלב 7 — רכיב שעון החול והגדרות טיימר
- `components/Hourglass/` (SVG: החול העליון יורד, התחתון מתמלא, זרם חול מונפש, פעימה אדומה ב-10% האחרונים) והוק `hooks/useCountdown.js` שמבוסס על `Date.now()` מול `started_at` מהשרת.
- `RoomForm`: מתג "⏳ שעון חול וטיימר". כשהוא דלוק מוצג "זמן לכל שלב (דקות)" (השדה הקיים) ו"ניקוד מינימלי לכניסה" (כבר קיים). `validateRoomInput` בודק טיימר רק כשהוא דלוק.
- `ManageRoomQuestions`: שדה אופציונלי "זמן לשלב הזה".

### שלב 8 — מנוע המשחק בשרת
- `enterRoom`: מאמת `min_points` (מחזיר 403 עם כמות החסרות), ומחזיר לכל שאלה `{best_score, completed, unlocked}` ואת `currentStage`.
- חדש: `POST /game/question/:id/start`. בודק שהשלב פתוח (השלב הקודם הושלם), יוצר ניסיון `active` עם `started_at`, ומחזיר `timeLimit`.
- `submitAnswer`: עובד מול הניסיון הפעיל. אם הזמן עבר, הניסיון `failed`. אם התשובה נכונה, מחושב ציון לפי הנוסחה. אם הוא גבוה מהשיא, השיא מתעדכן ומתווסף `delta` ל-`users.points`. מחזיר את השדות הקיימים (`isCorrect, message, pointsEarned`) ובנוסף `score, bestScore, improved, nextUnlocked, roomCompleted`.
- חדש: `POST /game/question/:id/timeout` מסמן כישלון (השרת מאמת גם בעצמו).
- `requestHint` עובר לדרגות (שלב 12).
- חדש: `GET /game/progress` (התקדמות לכל חדר, בשביל הלובי) ו-`GET /game/leaderboard`.
**בדיקה:** תרחישי Postman: שלב נעול → 403, תשובה אחרי שהזמן עבר → נכשל, שיפור שיא → רק הפרש הנקודות מתווסף.

### שלב 9 — PlayRoom: שלבים, טיימר, כישלון ופתיחת מנעול
- ניתוב `/play/:roomId?stage=N`. בלי `stage` נכנסים לשלב הפתוח המתקדם ביותר.
- שעון חול לשלב. כשהזמן נגמר: `timeout` וחלונית כישלון מעוצבת (סוג מודל חדש `failure`, לא מגילה) עם "נסה שוב" ו"חזרה לכל החדרים".
- הצלחה: הצגת הציון (בסיס + בונוס, ו"שיא חדש!" אם יש), ואנימציית פתיחת מנעול לשלב הבא.
- חדר בלי שעון חול מתנהג כמו היום (עם ניקוד בונוס לפי שאלה פתוחה 2).

### שלב 10 — לובי: התקדמות ונעילות
- `RoomCard`/`Lobby`: שורת 🗝️/🔒 לכל שלב + `X/N`, מפתחות לחיצים, חותמת "פוצח", ועמעום חדרים נעולים עם "דרושות X · חסרות לך Y".

### שלב 11 — מסך סיום וטבלת מובילים
- מסך סיום חדר: ציון לכל שלב, סה"כ, 1–3 כוכבים (לפי אחוז מתוך `10×N`), ושיאים שנשברו.
- טבלת מובילים בלובי (10 הראשונים + המיקום שלי).

### שלב 12 — אלמנטים משחקיים
- **מנעול קומבינציה:** `element_type='lock'` עם `lock_code` ותוכן שנחשף (טקסט או תמונה). הקוד נבדק בשרת.
- **רמזים בדרגות:** `questions.hint_text_2 NULL`. רמז 1 עולה −1, רמז 2 עולה −1 נוספת (שאלה פתוחה 3).
- **הישגים:** טבלאות `achievements` ו-`user_achievements`, נבדקים בסוף ניסיון. מוצגים בפרופיל או ב-Navbar, עם הודעה קופצת כשנפתח הישג.

## מה חייב להישמר (אסור לשבור)
### רכיבים
- `AuthContext` (`user, authenticate, logout, updatePoints`) ו-localStorage (`user`, `token`). `ProtectedRoute` עם `allowedRoles`. `Modal` עם כל ה-props, כולל `confirmType='scroll'`. `RoomForm` המשותף ל-Create ול-Edit. `Navbar`, `RoomCard`, `RoomElementsManager`.
- העיצוב: `#0f172a/#020617`, זהב `#dfb76c`, Frank Ruhl Libre בממשק, RTL.
### חיבורים
- `POST /api/auth/register|login` ⇒ `{success,token,user{id,username,role,points}}`
- `/api/rooms`: `GET /`, `GET /my-rooms`, `POST /create`, `PUT /update/:id`, `DELETE /delete/:id`, `GET /:id`
- `/api/rooms/:roomId/questions` (GET/POST), `PUT /questions/update/:id`, `DELETE /questions/delete/:id`
- `/api/rooms/:roomId/elements` (GET/POST), `DELETE /elements/:id`
- `/api/game/room/:roomId/enter|finish`, `/api/game/question/:id/hint|submit`. **השדות הקיימים בתשובות נשארים, ורק מוסיפים חדשים.**
- `GET /api/assets?type&page&limit` ⇒ `{assets,hasMore}`
- **סדר ה-mount ב-`server.js`** (`roomElementRoutes` לפני `roomRoutes`) לא משתנה.
- ראוטים בלקוח: `/login /register /lobby /play/:roomId /developer /developer/create-room /developer/edit-room/:roomId /manage-room/:roomId`.
- DB: רק `ADD COLUMN` או טבלאות חדשות, עם ברירות מחדל. לא מוחקים ולא משנים שמות.
### משתני סביבה
- שרת: `PORT, DB_HOST, DB_USER, DB_PASSWORD, DB_NAME` + חדש `JWT_SECRET`. לקוח: חדש `VITE_API_URL`.
### קבצים קריטיים
- `server/.env`: לא משנים ערכים, רק מוסיפים `JWT_SECRET`. `package.json` (שניהם): רק מוסיפים `multer`, `express-rate-limit` וסקריפטים. `seedAssets.js` (מדלג על תת-תיקיות, אז `uploads/` בטוח). קבצי מדיה קיימים ב-`public/assets/**` לא נוגעים.

## סיכונים
- **מיגרציית סיסמאות:** נבדוק קודם על משתמש ניסיון.
- **שינוי ניקוד:** הנקודות הקיימות של שחקנים ישתנו לפי ההחלטה בשאלה 1.
- **אכיפת זמן:** הבדל שעון בין לקוח לשרת. הספירה בלקוח מבוססת על `started_at` מהשרת, ויש סובלנות של 2 שניות.
- **הסיסמה של ה-DB כבר בהיסטוריית Git.** אם הריפו ב-GitHub ציבורי, מומלץ להחליף אותה.
- **היקף גדול (13 שלבים):** כל שלב עובר commit ובדיקה בנפרד, באישורך.

## תשובות לשאלות הפתוחות (נסגרו)
1. איפוס נתוני ההתקדמות והנקודות הניסיוניים ל-0 (במיגרציה של שלב 6).
2. חדר בלי שעון חול: אין בונוס זמן, מקסימום 7 לשלב.
3. רמז 1 מוריד 1 נקודה, רמז 2 מוריד 1 נוספת.
4. מיגרציה שמוודאת אוטומטית ש-יעל ונעמי מוגדרות `role='developer'` (נכללת בשלב 1: `migrations/001_ensure_admins.sql` + סקריפט `npm run migrate`).
5. `npm run migrate`: סקריפט Node שמריץ קבצי SQL ממוספרים ומתעד בטבלה `schema_migrations` אילו כבר רצו.
6. רקע המגילה בנוי ב-CSS בלבד.
7. תמונות שהועלו זמינות לכל המנהלים ומשמשות גם לרקע וגם לשער.

## אופן עבודה
שלב אחד בכל פעם, בדיקה, ו-commit נפרד על ה-branch רק באישור. **סבב נוכחי: שלב 0 + שלב 1, ועצירה לאישור ול-commit.**

## יומן ביצוע
- [x] 0 הכנה · [x] 1 הרשמה · [x] 2 אבטחה · [ ] 3 ניקוי · [ ] 4 העלאה · [ ] 5 מגילות · [ ] 6 DB · [ ] 7 שעון חול · [ ] 8 מנוע · [ ] 9 PlayRoom · [ ] 10 לובי · [ ] 11 סיום ומובילים · [ ] 12 אלמנטים

## אימות
- בכל שלב: הרצת השרת (`npm run dev`) והלקוח (`npm run dev`), ובדיקה בדפדפן המובנה של הזרימה הרלוונטית. `npm run lint` בלקוח. בדיקות API עם curl לשלבים 2 ו-8.
- לפני מיזוג: סיבוב מלא. שחקן חדש נרשם, משחק חדר בטיימר, נכשל ומנסה שוב, משפר שיא, נפתח לו חדר לפי ניקוד, ומופיע בטבלת המובילים. מנהלת יוצרת חדר עם תמונה שהעלתה, מגילה ארוכה ומנעול קומבינציה.
- commit אחרי כל שלב רק באישורך. אין merge או push בלי בקשה.

## הערות מהביצוע
- **שלב 2:** גם `server/node_modules` (1,143 קבצים) היה שמור ב-Git, והוצא מהמעקב יחד עם `.env`. הקבצים נשארו בדיסק.
- **שלב 2:** סיסמת ה-DB והמפתח הישן `my_super_secret_key_123` עדיין קיימים בהיסטוריית Git וב-GitHub. מומלץ להחליף את סיסמת ה-DB אם הריפו ציבורי.
- **שלב 2:** אחרי החלפת `JWT_SECRET` כל המשתמשים המחוברים צריכים להתחבר מחדש פעם אחת.
