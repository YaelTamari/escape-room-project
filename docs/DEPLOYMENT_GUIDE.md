# 🚀 מדריך העלאה לענן: חינם לגמרי, בלי לאבד אף קובץ

> המדריך הזה מוביל צעד אחר צעד מהמחשב שלך לאתר חי.
> המטרה: כל החדרים, השאלות, המוזיקה, התמונות שהועלו וההקלטות מהמיקרופון נשארים שלמים. גם כשהשרת "נרדם" וגם כשהוא מתעדכן.
>
> 📄 קשור: [`STATUS_AND_QUESTIONS.md`](STATUS_AND_QUESTIONS.md) · [`LEARNING_GUIDE.md`](LEARNING_GUIDE.md) (פרק 44)

---

## 🧭 התמונה הגדולה: מה רץ איפה

| חלק | שירות (חינמי) | מה שמור שם |
|---|---|---|
| האתר (React) | **Vercel** (או Cloudflare Pages) | הקבצים הבנויים של `client` |
| השרת (Express) | **Render** | רק קוד. **הדיסק שלו זמני**: נמחק בכל עדכון ובכל "השכמה" משינה |
| מסד הנתונים | **TiDB Cloud** (מומלץ) או Aiven | חדרים, שאלות, משתמשים, התקדמות, ורשימת הקבצים |
| קבצים שמועלים מהאתר | **Cloudinary** | רקעים, מפות, תמונות לחלונות, שמע והקלטות |

### למה שום דבר לא יימחק
- **קבצים מובנים** (רקעים, אייקונים, מנגינות האווירה, `מתח1.mp3`...) נמצאים ב-Git. Render מוריד אותם מחדש בכל עדכון.
- **קבצים שמנהלים מעלים** הולכים ל-Cloudinary (כשמוגדר `CLOUDINARY_URL`). ב-DB נשמרת כתובת `https://res.cloudinary.com/...` מלאה, ולא קובץ בדיסק של השרת.
- **8 הקבצים שכבר הועלו** (4 רקעים, 3 הקלטות, תמונה לפנס) עוברים ל-Cloudinary עם סקריפט, **לפני** שמעתיקים את ה-DB. כך ה-DB שעולה לענן כבר מצביע לכתובות הנכונות.

> ⚠️ **שני דברים שחייבים לשמור בצד:** `CLOUDINARY_URL` ופרטי ה-DB בענן. אל תכניסי אותם ל-Git. מקומם רק ב-`.env` במחשב ובלוח הבקרה של Render ו-Vercel.

---

## שלב 1 · Cloudinary: חשבון ומפתח (5 דקות) ✅ בוצע

1. נרשמים ב-**cloudinary.com** (Sign up for free). אין צורך בכרטיס אשראי.
2. בלוח הבקרה (Dashboard / "Programmable Media"), מחפשים את **API Environment variable**. הוא נראה כך:
   `CLOUDINARY_URL=cloudinary://<API_KEY>:<API_SECRET>@<CLOUD_NAME>`
3. מעתיקים את השורה כולה לקובץ `server/.env` **במחשב שלך** (בשורה חדשה).
   - ⚠️ בלוח הבקרה ה-API Secret מוצג מוסתר (`****`). צריך ללחוץ על סמל העין או על כפתור ההעתקה, אחרת Cloudinary יחזיר `Invalid Signature`.

> 💡 התוכנית החינמית תומכת בתמונות, וגם בשמע ובווידאו. שמע נשמר אצלם כסוג `video`, וזה תקין.

---

## שלב 2 · העברת הקבצים הקיימים ל-Cloudinary (במחשב שלך) ✅ בוצע (2026-12-21)

ה-MySQL המקומי צריך לרוץ. מתוך התיקייה `server`:

```powershell
cd server
```

**הרצה יבשה** (רק מציגה מה ייעשה, לא משנה כלום):
```powershell
npm run migrate:uploads
```
אמורים להופיע 8 קבצים (#43, #49, #50, #58, #62, #63, #64, #65).

**ביצוע:**
```powershell
npm run migrate:uploads -- --apply
```

מה הסקריפט עושה:
- מעלה כל קובץ ל-Cloudinary, ובודק שהוא באמת נפתח בכתובת החדשה.
- רק אחרי שכולם הצליחו, מעדכן את ה-DB בטרנזקציה אחת: גם `assets.file_url`, וגם כל מקום אחר שבו הנתיב נשמר (למשל הגדרות המפה, תיבת הנגינה והפנס ב-`room_elements.config`).
- **לא מוחק** את הקבצים המקומיים.
- שומר יומן ב-`server/migration-logs/`. אם משהו נראה לא טוב:
  ```powershell
  npm run migrate:uploads -- --revert migration-logs/<שם-הקובץ>.json
  ```

**בדיקה:** מפעילים את האתר מקומית כרגיל. נכנסים לחדר עם רקע שהעלית ולחדר עם הקלטה. הכול אמור לעבוד כמו קודם, רק שהקבצים מגיעים עכשיו מ-Cloudinary.

---

## שלב 2.5 · חדרים מוכנים (לא חובה) ✅ בוצע

```powershell
npm run seed:rooms
```
מוסיף 6 חדרים מוכנים תחת יעל, ומעלה לגלריה 3 רקעים ומפות מ-`server/seed/curated`. חדר שכבר קיים לא משתנה. `--replace` בונה אותם מחדש.

## שלב 3 · ייצוא ה-DB המקומי ✅ בוצע

עדיין בתיקייה `server`:
```powershell
npm run db:export
```
נוצר קובץ `server/db-export/escape-room-<תאריך>.sql` עם כל 15 הטבלאות וכל השורות: חדרים, שאלות, אלמנטים, משתמשים, מנגינות, שיאים והתקדמות.

> 🔒 בקובץ יש משתמשים (עם סיסמאות מוצפנות). התיקייה `db-export/` מוחרגת מ-Git, אז אל תשלחי אותו לאף אחד.
> 💡 הסקריפט לא צריך mysqldump (הוא לא מותקן אצלך). הוא נבדק בהעברה מלאה ל-DB זמני: אותו מבנה ואותו תוכן בכל 15 הטבלאות.

---

## שלב 4 · מסד נתונים בענן: TiDB Cloud (מומלץ) ✅ בוצע (2026-12-21)

**למה TiDB:** חינמי, לא "נרדם", ותואם MySQL. האפשרות השנייה, Aiven, מוסברת בסוף.

1. נרשמים ב-**tidbcloud.com** ויוצרים cluster מהסוג החינמי (**Starter**, לשעבר Serverless).
   - **אזור:** קרוב לשרת. למשל `Frankfurt (eu-central-1)`, ואז גם ב-Render בוחרים Frankfurt.
2. בתוך ה-cluster: **SQL Editor**, ומריצים:
   ```sql
   CREATE DATABASE escape_room;
   ```
3. לוחצים **Connect**, בוחרים "General" / Node.js, ו-**Generate password**. מעתיקים: Host, Port (4000), User (נראה כמו `xxxx.root`) והסיסמה.
4. במחשב, יוצרים קובץ חדש **`server/.env.cloud`** (מוחרג מ-Git):
   ```
   DB_HOST=gateway01.eu-central-1.prod.aws.tidbcloud.com
   DB_PORT=4000
   DB_USER=xxxx.root
   DB_PASSWORD=<הסיסמה>
   DB_NAME=escape_room
   DB_SSL=true
   ```
5. ייבוא. קודם **בדיקה** (מציגה לאן ייכתב ומה, בלי לשנות כלום):
   ```powershell
   npm run db:import -- db-export/escape-room-<תאריך>.sql --env .env.cloud
   ```
   ואז **ביצוע**:
   ```powershell
   npm run db:import -- db-export/escape-room-<תאריך>.sql --env .env.cloud --yes
   ```
   בסוף מופיעה רשימת הטבלאות עם מספר השורות. אמור להתאים לייצוא.

> ⚠️ הייבוא בונה מחדש כל טבלה שבקובץ. הוא מיועד ל-DB ריק, להעברה הראשונה.

---

## שלב 5 · השרת ב-Render ✅ בוצע: `https://escape-room-project.onrender.com`

לפני כן: הקוד צריך להיות ב-GitHub (הענף `feature/escape-room-upgrade` כבר נדחף).

1. נרשמים ב-**render.com** עם GitHub. אחר כך **New → Web Service** ובוחרים את הריפו `escape-room-project`.
2. ההגדרות:

| שדה | ערך |
|---|---|
| Branch | `feature/escape-room-upgrade` (לפי ההחלטה: מיזוג ל-`main` אחרי שהאתר נבדק) |
| Root Directory | `server` |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm run migrate && npm start` |
| Instance Type | **Free** |
| Region | אותו אזור כמו ה-DB (למשל Frankfurt) |

3. **Environment Variables:**

| שם | ערך |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | כמו ב-`.env.cloud` |
| `DB_SSL` | `true` |
| `JWT_SECRET` | **חדש** (ראי למטה) |
| `CLOUDINARY_URL` | כמו ב-`server/.env` |
| `TRUST_PROXY` | `1` |
| `CLIENT_ORIGIN` | בינתיים ריק. ממלאים בשלב 7 |

   ליצירת `JWT_SECRET` חדש (מריצים במחשב ומעתיקים את התוצאה):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
4. ב-**Advanced**: Health Check Path = `/api/health`.
5. **Create Web Service.** אחרי כמה דקות מקבלים כתובת כמו `https://escape-room-xxxx.onrender.com`.
   - **בדיקה:** פותחים `https://...onrender.com/api/health`. צריך להופיע `Server is running perfectly...`
   - **בדיקה שנייה:** `https://...onrender.com/assets/ui-icons/trophy.png` מציג גביע.

> 😴 **על השינה:** בתוכנית החינמית, אחרי 15 דקות בלי ביקורים השרת נרדם. הכניסה הבאה לוקחת בערך 30–60 שניות (מסך הטעינה עם היער יופיע). שום מידע לא הולך לאיבוד, כי כלום לא שמור בדיסק שלו.

---

## שלב 6 · האתר ב-Vercel ✅ בוצע: `https://escape-room-project-nine.vercel.app`

1. נרשמים ב-**vercel.com** עם GitHub. אחר כך **Add New → Project** ובוחרים את הריפו.
2. ההגדרות:
   - **Root Directory:** `client`
   - **Framework:** Vite (מזוהה לבד). Build: `npm run build`, Output: `dist`
3. **Environment Variables:**

| שם | ערך |
|---|---|
| `VITE_API_URL` | כתובת Render, בלי `/` בסוף. למשל `https://escape-room-xxxx.onrender.com` |
| `VITE_SITE_URL` | כתובת האתר ב-Vercel (אם עוד לא ידועה, ממלאים אחרי הפריסה הראשונה ועושים Redeploy) |

4. **Deploy.**
5. **הענף:** Vercel מפרסם לכתובת הראשית רק את הענף הראשי (`main`). כל עוד העבודה ב-`feature/escape-room-upgrade`, יש שתי אפשרויות:
   - **Settings → Git → Production Branch** = `feature/escape-room-upgrade`.
   - או למזג ל-`main` (החלטה שלך).

> 🔁 רענון של `/lobby` או קישור ישיר לחדר עובדים, כי נוסף `client/vercel.json` שמחזיר `index.html` לכל כתובת.
> **Cloudflare Pages במקום Vercel?** אותן הגדרות: Root `client`, Build `npm run build`, Output `dist`, ואותם משתנים. הקובץ `client/public/_redirects` כבר מטפל שם ברענון.

---

## שלב 7 · חיבור הקצוות ✅ בוצע (נבדק: CORS מאשר רק את Vercel, og:url מצביע ל-Vercel)

1. **ב-Render**, `CLIENT_ORIGIN` = כתובת האתר ב-Vercel (למשל `https://escape-room.vercel.app`, בלי `/` בסוף). אחר כך Save, והשרת יעלה מחדש.
2. **ב-Vercel**, מוודאים ש-`VITE_SITE_URL` היא הכתובת הסופית, ואז **Deployments → Redeploy** (משתני `VITE_` נכנסים רק בבנייה).

---

## שלב 8 · בדיקה מלאה (10 דקות) ✅ נבדק ידנית, הכול עובד (2026-12-21)

- [x] הלובי נטען עם כל החדרים ותמונות השער.
- [x] התחברות עם המשתמש שלך. אחרי החלפת `JWT_SECRET` כל אחד צריך להתחבר פעם אחת מחדש.
- [x] חדר עם רקע שהעלית: הרקע מופיע (כתובת `res.cloudinary.com`).
- [x] חדר עם תיבת נגינה / תחנת שמע במפה: ההקלטה מתנגנת.
- [x] חדר עם פנס על תמונה שהעלית.
- [x] מוזיקת רקע ושעון החול עם `מתח1.mp3`.
- [x] בדשבורד: להעלות תמונה חדשה ולהקליט הקלטה. אחר כך ב-Render **Manual Deploy → Restart**, לחזור לחדר ולוודא שהן עדיין שם.
- [x] רענון של `/lobby`: אין 404. (נבדק: `/lobby`, `/play/86` ו-`/login` מחזירים 200)
- [x] שיתוף בוואטסאפ: מופיעה תמונה מקדימה.

---

## שלב 9 · מיזוג ל-main ✅ בוצע

הענף `feature/escape-room-upgrade` מוזג ל-`main` ונדחף. **צריך לעשות פעם אחת:**
1. **ב-Render:** Settings → Build & Deploy → **Branch** = `main`.
2. **ב-Vercel:** Settings → Git → **Production Branch** = `main`.

מעכשיו כל `git push` ל-`main` מעדכן את האתר ואת השרת לבד.

---

## שלב 10 · V2: חיבור שנשמר, Google ומיילים (לפני שמעלים את V2)

> המיזוג ל-`main` אושר ב-2026-12-22, אחרי שהוגדרו המשתנים ונבדק הגיבוי של TiDB.

### 10.1 גיבוי, כי Render מריץ את מיגרציה 015 לבד
- מיגרציה 015 רק **מוסיפה** (עמודות וטבלאות). ובכל זאת, לפני ההעלאה: `npm run db:export` מול TiDB (עם `.env.cloud`, כמו בשלב 3), ולשמור את הקובץ.

### 10.2 Google Sign-In (10 דקות)
1. **console.cloud.google.com** ← פרויקט חדש (למשל EscapeMaster).
2. **APIs & Services → OAuth consent screen:** External, שם האפליקציה, אימייל לתמיכה, הלוגו (`client/public/icons/icon-512.png`). Scopes: רק `email`, `profile`, `openid`.
3. **Credentials → Create credentials → OAuth client ID** ← **Web application**.
4. **Authorized JavaScript origins:**
   - `https://escape-room-project-nine.vercel.app` (או הדומיין שלך)
   - `http://localhost:5173` ו-`http://localhost:4173` (לפיתוח)
5. **Redirect URIs:** לא צריך (הכפתור עובד בחלון קופץ).
6. את ה-**Client ID** (לא את ה-Secret! אין בו צורך) מכניסים:
   - **Render:** `GOOGLE_CLIENT_ID`
   - **Vercel:** `VITE_GOOGLE_CLIENT_ID` (ואז Redeploy, כי זה נכנס בזמן הבנייה)
   - מקומית: `server/.env` ו-`client/.env`.
- **בלי Client ID:** הכפתור פשוט לא מוצג, וכל השאר עובד.

### 10.3 מיילים עם Resend (איפוס סיסמה)
1. **resend.com** ← חשבון חינמי (3,000 מיילים בחודש).
2. **Domains → Add domain:** צריך דומיין משלך (למשל `escapemaster.co.il`) ולהוסיף אצל ספק הדומיין את רשומות ה-DNS שהם מציגים.
   - **בלי דומיין:** אפשר לבדוק עם `onboarding@resend.dev`, אבל הוא שולח **רק לאימייל של בעלת החשבון ב-Resend**.
3. **API Keys → Create** (הרשאה: Sending access).
4. **Render → Environment:**
   - `RESEND_API_KEY` = המפתח (סוד! רק כאן)
   - `EMAIL_FROM` = `EscapeMaster <no-reply@הדומיין-שלך>`
   - `APP_BASE_URL` = `https://escape-room-project-nine.vercel.app`
- **בלי מפתח:** "שכחתי סיסמה" עונה כרגיל, אבל המייל לא יוצא (ביומן של Render תופיע אזהרה, בלי הקישור).

### 10.4 עוד משתנים ב-Render
- `NODE_ENV=production` (העוגייה תמיד Secure).
- `TRUST_PROXY=2` (אושר): בקשות ההתחברות מגיעות דרך Vercel, ולכן יש שני שרתי ביניים. **משנים מ-1 ל-2 רק כש-V2 עולה**, לא לפני.

### 10.5 ה-proxy ב-Vercel
- `client/vercel.json` מעביר את `/api/auth/*` אל `https://escape-room-project.onrender.com/api/auth/*`. **אם כתובת השרת משתנה, צריך לעדכן גם כאן.**
- **למה:** Safari חוסם עוגיות של אתר אחר (onrender.com). דרך ה-proxy העוגייה שייכת לכתובת של האתר.
- **שימי לב:** Preview של Vercel מענף V2 פונה לשרת **החי** ב-Render. עד שהשרת מתעדכן ל-V2, ההתחברות ב-Preview לא תעבוד (`/api/auth/refresh` עוד לא קיים שם).

### 10.6 בדיקה אחרי ההעלאה
1. הרשמה עם "זכור אותי" ← סגירת הדפדפן ← פתיחה מחדש: עדיין מחוברת.
2. **באייפון (Safari):** אותו דבר.
3. "המשך עם Google" (חשבון חדש) ← לובי.
4. "שכחתי סיסמה" ← המייל מגיע (בדקי ספאם) ← קישור ← סיסמה חדשה ← כניסה.
5. אחרי האיפוס: מכשיר אחר שהיה מחובר מתנתק.

6. **התקנה על טלפון:** אנדרואיד (כרום): "התקנה" בכרטיס שבלובי. אייפון (ספארי): שיתוף ← הוספה למסך הבית. לבדוק שהפס העליון לא מוסתר, גם לרוחב.

### 10.7 סדר ההעלאה
1. גיבוי TiDB (10.1).
2. משתני Render: `TRUST_PROXY=2`, `NODE_ENV=production`, ואם מוכנים: Google, Resend ו-`APP_BASE_URL`.
3. משתני Vercel: `VITE_GOOGLE_CLIENT_ID` (אם מוכן).
4. מיזוג ל-`main` (רק באישורך). Render ו-Vercel נבנים לבד.
5. בדיקה (10.6).

### 10.8 מה חדש ב-V2
**נתיבי API:**

| נתיב | תפקיד |
|---|---|
| `POST /api/auth/refresh` | טוקן גישה חדש מהעוגייה |
| `POST /api/auth/logout` | ביטול החיבור בשרת ומחיקת העוגייה |
| `POST /api/auth/google` · `/google/link` | כניסה עם Google · חיבור לחשבון קיים |
| `POST /api/auth/forgot-password` | שליחת קישור איפוס |
| `POST /api/auth/reset-password/check` · `/reset-password` | בדיקת הקישור · קביעת סיסמה |
| `POST /api/game/room/:id/finish` | קיים. עכשיו מאמת בשרת שכל השלבים נפתרו |

**DB (מיגרציה 015):** טבלאות `refresh_sessions` ו-`password_reset_tokens`. ב-`users`: `google_sub`, `password_changed_at`, ו-`password` מותר ריק.

**אייקונים:** המקור הוא `design-sources/brand/`. להחלפה: `python server/scripts/build_app_icons.py`, ואז build. ה-manifest מוגדר ב-`client/vite.config.js`.

### 10.9 בדיקות לפני כל העלאה
- `cd server` ← `npm test` (צריך MySQL מקומי. לא רץ מול DB בענן).
- `cd client` ← `npm test`, `npm run lint`, `npm run build`.

### 10.10 מגבלות ידועות
- **מיגרציות ב-TiDB:** כל `ALTER` עושה דבר אחד. אין להוסיף עמודה ואינדקס עליה באותה פקודה. לקובץ עם כמה `ALTER` מוסיפים את השורה `-- @resumable`.
- Render החינמי נרדם אחרי 15 דקות: הכניסה הראשונה איטית (מוצג מסך התעוררות).
- מגבלת הניסיונות נשמרת בזיכרון של השרת, ומתאפסת כשהוא עולה מחדש.
- משחק דורש אינטרנט. בלי רשת נפתחת רק מעטפת האתר.
- בלי דומיין מאומת ב-Resend אי אפשר לשלוח מיילי איפוס לשחקנים.

---

## נספח א · Aiven במקום TiDB

1. **aiven.io**: יוצרים שירות MySQL בתוכנית **Free**.
2. מעתיקים Host, Port, User (`avnadmin`), Password ו-Database (`defaultdb`, או יוצרים `escape_room`).
3. מורידים את **CA certificate**. ב-`.env.cloud` וב-Render מוסיפים `DB_SSL=true`, ו-`DB_SSL_CA` עם תוכן התעודה בשורה אחת (כל ירידת שורה ← `\n`).
4. ממשיכים מאותו שלב 4.5 (ייבוא).

## נספח ב · מה בקוד מאפשר את כל זה

| קובץ | תפקיד |
|---|---|
| `server/services/fileStorage.js` | עם `CLOUDINARY_URL`: העלאה לענן. בלי: שמירה בתיקייה המקומית, כמו קודם |
| `server/config/dbOptions.js` | פורט, SSL ותעודת CA לחיבור ל-DB בענן |
| `server/scripts/migrateUploadsToCloud.js` | העברת הקבצים הקיימים + עדכון ה-DB, כולל ביטול |
| `server/scripts/dbTransfer.js` | ייצוא / ייבוא של ה-DB כולו, בלי mysqldump |
| `server/scripts/seedCuratedRooms.js` | 6 החדרים המוכנים, דרך בדיקות השרת של העורך |
| `client/src/config.js` (`assetUrl`) | מקבל גם כתובות `https://` מלאות, וגם נתיבים יחסיים |
| `client/vercel.json`, `client/public/_redirects` | רענון של כתובות פנימיות ב-Vercel / Cloudflare. ב-Vercel גם ה-proxy של `/api/auth` (V2) |
| `server/services/sessionService.js`, `client/src/auth/session.js` | V2: עוגיית החיבור, rotation, וטוקן גישה בזיכרון |

## נספח ג · אבטחה לפני שהאתר ציבורי
- **סיסמת ה-MySQL המקומית הישנה** נשמרה פעם בהיסטוריית Git. ב-DB בענן יש סיסמה חדשה, כך שזה כבר לא חושף אותו. בכל זאת, כדאי להחליף גם את המקומית.
- `CLOUDINARY_URL`, `JWT_SECRET`, `RESEND_API_KEY` ופרטי ה-DB: רק בלוח הבקרה של Render ובקובצי `.env` במחשב. (`GOOGLE_CLIENT_ID` אינו סוד, אבל גם הוא לא נכנס ל-Git.)
- אם המפתח של Cloudinary דלף, מייצרים חדש בלוח הבקרה שלהם (API Keys) ומעדכנים ב-Render.
