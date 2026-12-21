// מעביר ל-Cloudinary את הקבצים שמנהלים העלו בעבר (תיקיות uploads המקומיות), ומעדכן את ה-DB לכתובות החדשות.
//
// למה: בענן הדיסק של השרת נמחק בכל עדכון / שינה, ותיקיות uploads גם לא נמצאות ב-Git.
// הקבצים המובנים (רקעים, אייקונים, מנגינות) כן ב-Git, ולכן נשארים כמו שהם.
//
// מה מתעדכן ב-DB:
//   1. assets.file_url: הנתיב המקומי מוחלף בכתובת https של Cloudinary.
//   2. כל עמודת טקסט / JSON שמכילה את הנתיב הישן (למשל room_elements.config, שבו נשמרות כתובות של
//      מפות, הקלטות ותמונות לפנס). העמודות נמצאות אוטומטית, כך ששום חדר לא נשאר עם נתיב ישן.
//
// בטיחות:
//   - ברירת המחדל היא "הרצה יבשה": רק מציג מה ייעשה. כדי לבצע בפועל: --apply
//   - כל קובץ נבדק שהוא באמת זמין בכתובת החדשה לפני שה-DB משתנה.
//   - כל עדכוני ה-DB בטרנזקציה אחת. אם משהו נכשל, שום דבר לא משתנה.
//   - הקבצים המקומיים לא נמחקים.
//   - נשמר יומן (migration-logs/…json) עם כל החלפה, וממנו אפשר לבטל: --revert <קובץ יומן>
//   - הרצה חוזרת בטוחה: מה שכבר הועבר לא מופיע שוב, ו-Cloudinary לא משכפל קובץ קיים.
//
// הרצה (מתוך server, עם משתני Cloudinary ב-.env):
//   npm run migrate:uploads              ← הרצה יבשה
//   npm run migrate:uploads -- --apply   ← ביצוע
//   npm run migrate:uploads -- --revert migration-logs/uploads-to-cloud-XXXX.json
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.join(__dirname, '..');
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });

// אחרי dotenv, כדי ש-fileStorage יראה את משתני Cloudinary
const { isCloudStorage, uploadBufferToCloud, UPLOAD_TARGETS, PUBLIC_ROOT } = await import('../services/fileStorage.js');
const { dbConnectionOptions } = await import('../config/dbOptions.js');

const LOG_DIR = path.join(SERVER_ROOT, 'migration-logs');
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const revertIndex = args.indexOf('--revert');
const REVERT_FILE = revertIndex >= 0 ? args[revertIndex + 1] : null;

// מאיזו תיקיית uploads הקובץ, ולכן לאיזו תיקייה ב-Cloudinary (שמע → resource_type video)
const uploadTypeOf = (fileUrl) =>
    Object.entries(UPLOAD_TARGETS).find(([, dir]) => fileUrl.startsWith(`${dir}/`))?.[0] || null;

// כל עמודות הטקסט וה-JSON ב-DB, כדי להחליף נתיבים ישנים בכל מקום שבו הם נשמרו
const textColumns = async (conn) => {
    const [cols] = await conn.query(
        `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND DATA_TYPE IN ('char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext', 'json')
           AND NOT (TABLE_NAME = 'assets' AND COLUMN_NAME = 'file_url')`
    );
    return cols;
};

// מחליף from → to בכל עמודות הטקסט. מחזיר כמה שורות השתנו בכל עמודה
const replaceEverywhere = async (conn, cols, from, to) => {
    const changes = [];
    for (const { t, c } of cols) {
        const [res] = await conn.query(
            'UPDATE ?? SET ?? = REPLACE(??, ?, ?) WHERE ?? LIKE ?',
            [t, c, c, from, to, c, `%${from}%`]
        );
        if (res.affectedRows) changes.push(`${t}.${c}: ${res.affectedRows}`);
    }
    return changes;
};

const isReachable = async (url) => {
    try {
        const res = await fetch(url, { method: 'HEAD' });
        return res.ok;
    } catch {
        return false;
    }
};

async function migrate(conn) {
    if (!isCloudStorage()) {
        throw new Error('לא הוגדרו משתני Cloudinary ב-server/.env (CLOUDINARY_URL, או CLOUD_NAME + API_KEY + API_SECRET)');
    }

    const [assets] = await conn.query(
        "SELECT id, type, name, file_url FROM assets WHERE file_url LIKE '/assets/%/uploads/%' ORDER BY id"
    );
    if (!assets.length) {
        console.log('✔ אין קבצים מקומיים להעברה. הכול כבר בענן.');
        return;
    }

    console.log(`${APPLY ? '▶ מעביר' : '🔎 הרצה יבשה:'} ${assets.length} קבצים\n`);
    const plan = [];
    for (const asset of assets) {
        const type = uploadTypeOf(asset.file_url);
        const localPath = path.join(PUBLIC_ROOT, ...asset.file_url.split('/').filter(Boolean));
        if (!type || !fs.existsSync(localPath)) {
            console.log(`  ⚠ #${asset.id} ${asset.file_url}: הקובץ לא נמצא בדיסק. מדלגת (ה-DB לא משתנה עבורו)`);
            continue;
        }
        plan.push({ asset, type, localPath });
        console.log(`  • #${asset.id} [${type}] ${asset.name} ← ${asset.file_url}`);
    }

    if (!APPLY) {
        console.log('\nכדי לבצע בפועל: npm run migrate:uploads -- --apply');
        return;
    }

    // שלב 1: העלאה ובדיקה שכל קובץ זמין. ה-DB עוד לא נגע
    const mapping = [];
    for (const { asset, type, localPath } of plan) {
        const publicId = path.parse(localPath).name; // אותו שם כמו המקומי: הרצה חוזרת לא משכפלת
        const result = await uploadBufferToCloud(fs.readFileSync(localPath), { type, publicId });
        if (!(await isReachable(result.secure_url))) {
            throw new Error(`הקובץ #${asset.id} הועלה אבל לא זמין בכתובת ${result.secure_url}. ה-DB לא שונה`);
        }
        console.log(`  ☁ #${asset.id} → ${result.secure_url}`);
        mapping.push({ id: asset.id, from: asset.file_url, to: result.secure_url });
    }

    // שלב 2: כל עדכוני ה-DB בטרנזקציה אחת
    const cols = await textColumns(conn);
    await conn.beginTransaction();
    try {
        for (const m of mapping) {
            await conn.query('UPDATE assets SET file_url = ? WHERE id = ? AND file_url = ?', [m.to, m.id, m.from]);
            m.otherColumns = await replaceEverywhere(conn, cols, m.from, m.to);
        }
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw new Error(`עדכון ה-DB נכשל ובוטל במלואו: ${err.message}`);
    }

    fs.mkdirSync(LOG_DIR, { recursive: true });
    const logFile = path.join(LOG_DIR, `uploads-to-cloud-${Date.now()}.json`);
    fs.writeFileSync(logFile, JSON.stringify({ database: process.env.DB_NAME, mapping }, null, 2));

    console.log(`\n✔ הועברו ${mapping.length} קבצים. הקבצים המקומיים לא נמחקו.`);
    mapping.filter(m => m.otherColumns.length).forEach(m => console.log(`  #${m.id} עודכן גם ב: ${m.otherColumns.join(', ')}`));
    console.log(`📄 יומן (לביטול): ${path.relative(SERVER_ROOT, logFile)}`);
}

// ביטול: מחזיר את הנתיבים המקומיים לפי היומן (הקבצים ב-Cloudinary נשארים)
async function revert(conn, file) {
    const { mapping } = JSON.parse(fs.readFileSync(path.resolve(SERVER_ROOT, file), 'utf8'));
    const cols = await textColumns(conn);
    await conn.beginTransaction();
    try {
        for (const m of mapping) {
            await conn.query('UPDATE assets SET file_url = ? WHERE id = ? AND file_url = ?', [m.from, m.id, m.to]);
            await replaceEverywhere(conn, cols, m.to, m.from);
        }
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw err;
    }
    console.log(`✔ בוטל: ${mapping.length} קבצים חזרו לנתיבים המקומיים`);
}

const conn = await mysql.createConnection({ ...dbConnectionOptions(), charset: 'utf8mb4' });
try {
    if (REVERT_FILE) await revert(conn, REVERT_FILE);
    else await migrate(conn);
} catch (err) {
    console.error('✖', err.message);
    process.exitCode = 1;
} finally {
    await conn.end();
}
