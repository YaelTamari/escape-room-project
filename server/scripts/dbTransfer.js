// העברת מסד הנתונים כולו (מבנה + כל הנתונים) מה-MySQL המקומי למסד בענן (TiDB Cloud / Aiven), בלי mysqldump.
//
// ייצוא — מה-DB שמוגדר ב-server/.env לקובץ SQL:
//   npm run db:export
//   → db-export/escape-room-<תאריך>.sql  (הקובץ לא נכנס ל-Git: יש בו משתמשים וסיסמאות מוצפנות)
//
// ייבוא — לקובץ env אחר, עם פרטי ה-DB בענן (למשל server/.env.cloud, גם הוא לא ב-Git):
//   npm run db:import -- db-export/escape-room-XXXX.sql --env .env.cloud          ← רק מציג לאן ומה
//   npm run db:import -- db-export/escape-room-XXXX.sql --env .env.cloud --yes    ← מבצע
//
// שימו לב: הייבוא מוחק ובונה מחדש כל טבלה שבקובץ (DROP TABLE IF EXISTS). מיועד ל-DB ריק / להעברה הראשונה.
// הקובץ הוא SQL רגיל, כך שאפשר גם לייבא אותו בכל כלי אחר (DBeaver, Workbench, mysql).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbConnectionOptions } from '../config/dbOptions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.join(__dirname, '..');
const EXPORT_DIR = path.join(SERVER_ROOT, 'db-export');
const ROWS_PER_INSERT = 100;
const STATEMENT_END = ';\n';

const [command, ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(name);
const flagValue = (name) => (rest.indexOf(name) >= 0 ? rest[rest.indexOf(name) + 1] : null);

const connect = async () => {
    const conn = await mysql.createConnection({
        ...dbConnectionOptions(),
        charset: 'utf8mb4',
        timezone: 'Z',
        dateStrings: true,      // תאריכים כמו שהם, בלי המרות אזור זמן
        // JSON חוזר כטקסט (ולא כאובייקט), כדי שייכתב לקובץ בדיוק כמו שהוא
        typeCast: (field, next) => (field.type === 'JSON' ? field.string('utf8') : next())
    });
    await conn.query("SET time_zone = '+00:00'");
    return conn;
};

async function exportDb() {
    dotenv.config({ path: path.join(SERVER_ROOT, '.env'), quiet: true });
    const conn = await connect();
    try {
        const [tables] = await conn.query(
            "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME"
        );
        const out = [
            `-- Escape room DB export · ${new Date().toISOString()} · ${tables.length} tables`,
            "SET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS = 0;\n"
        ];
        let totalRows = 0;
        for (const { name } of tables) {
            const [[create]] = await conn.query('SHOW CREATE TABLE ??', [name]);
            out.push(`DROP TABLE IF EXISTS ${mysql.escapeId(name)}${STATEMENT_END}${create['Create Table']}${STATEMENT_END}`);

            const [rows] = await conn.query('SELECT * FROM ??', [name]);
            totalRows += rows.length;
            for (let i = 0; i < rows.length; i += ROWS_PER_INSERT) {
                const chunk = rows.slice(i, i + ROWS_PER_INSERT);
                const cols = Object.keys(chunk[0]).map(c => mysql.escapeId(c)).join(', ');
                const values = chunk.map(r => `(${Object.values(r).map(v => mysql.escape(v)).join(', ')})`).join(',\n');
                out.push(`INSERT INTO ${mysql.escapeId(name)} (${cols}) VALUES\n${values}${STATEMENT_END}`);
            }
            console.log(`  • ${name}: ${rows.length} שורות`);
        }
        out.push(`SET FOREIGN_KEY_CHECKS = 1${STATEMENT_END}`);

        fs.mkdirSync(EXPORT_DIR, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const file = path.join(EXPORT_DIR, `escape-room-${stamp}.sql`);
        fs.writeFileSync(file, out.join('\n'), 'utf8');
        console.log(`\n✔ יוצאו ${tables.length} טבלאות ו-${totalRows} שורות → ${path.relative(SERVER_ROOT, file)}`);
    } finally {
        await conn.end();
    }
}

async function importDb() {
    const file = rest.find(a => a.endsWith('.sql'));
    const envFile = flagValue('--env');
    if (!file || !envFile) throw new Error('שימוש: npm run db:import -- <קובץ.sql> --env <קובץ env של הענן> [--yes]');

    const envPath = path.resolve(SERVER_ROOT, envFile);
    if (!fs.existsSync(envPath)) throw new Error(`קובץ ה-env לא נמצא: ${envPath}`);
    // רק פרטי ה-DB מקובץ הענן, ולא מ-.env המקומי
    for (const key of ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'DB_SSL', 'DB_SSL_CA']) delete process.env[key];
    dotenv.config({ path: envPath, quiet: true, override: true });

    const sql = fs.readFileSync(path.resolve(SERVER_ROOT, file), 'utf8');
    const statements = sql.split(STATEMENT_END).map(s => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
    const tableCount = statements.filter(s => s.startsWith('CREATE TABLE')).length;

    const conn = await connect();
    try {
        const [existing] = await conn.query(
            "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()"
        );
        console.log(`יעד: ${process.env.DB_HOST}:${process.env.DB_PORT || 3306} / ${process.env.DB_NAME}`);
        console.log(`בקובץ: ${tableCount} טבלאות, ${statements.length} פקודות. ביעד כרגע: ${existing.length} טבלאות`);
        if (!flag('--yes')) {
            console.log('\nזו בדיקה בלבד. כדי לייבא בפועל (טבלאות קיימות באותו שם יוחלפו!): הוסיפי --yes');
            return;
        }
        for (const [i, statement] of statements.entries()) {
            try {
                await conn.query(statement);
            } catch (err) {
                throw new Error(`פקודה ${i + 1} נכשלה: ${err.message}\n${statement.slice(0, 200)}…`);
            }
        }
        const [after] = await conn.query(
            "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME"
        );
        for (const { name } of after) {
            const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM ??', [name]);
            console.log(`  • ${name}: ${n} שורות`);
        }
        console.log(`\n✔ הייבוא הושלם (${after.length} טבלאות)`);
    } finally {
        await conn.end();
    }
}

try {
    if (command === 'export') await exportDb();
    else if (command === 'import') await importDb();
    else throw new Error('פקודה לא מוכרת. export או import');
} catch (err) {
    console.error('✖', err.message);
    process.exitCode = 1;
}
