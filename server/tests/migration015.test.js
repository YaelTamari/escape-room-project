// מיגרציה 015: מ-DB ישן, מכל נקודת עצירה אפשרית, ובהרצה חוזרת. רצה ב-DB זמני ב-MySQL המקומי, שנמחק בסוף.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbConnectionOptions } from '../config/dbOptions.js';
import { isResumable, runMigrationSql, splitStatements } from '../scripts/migrationRunner.js';

dotenv.config({ quiet: true });
const sql = fs.readFileSync(new URL('../migrations/015_auth_sessions_google_reset.sql', import.meta.url), 'utf8');
const statements = splitStatements(sql);
const DB = `escape_mig_test_${process.pid}_${Date.now().toString(36)}`;

const isLocalDb = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST || 'localhost');
let connection = null;
let created = false;
if (isLocalDb) {
    try {
        connection = await mysql.createConnection({ ...dbConnectionOptions(), database: undefined, charset: 'utf8mb4', multipleStatements: true });
        await connection.query(`CREATE DATABASE ${DB}`);
        created = true;
        await connection.query(`USE ${DB}`);
    } catch { /* MySQL כבוי או בלי הרשאה: הבדיקות מדולגות */ }
}
const skip = created ? false : 'צריך MySQL מקומי עם הרשאה ליצור DB זמני';

after(async () => {
    if (created) await connection.query(`DROP DATABASE ${DB}`);
    await connection?.end();
});

// טבלת users כמו לפני 015, עם משתמש קיים
const createOldUsers = () => connection.query(`
    CREATE TABLE users (
        id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL, email VARCHAR(160) NULL, CONSTRAINT uq_users_email UNIQUE (email)
    );
    INSERT INTO users (username, password, email) VALUES ('old', 'old-hash', 'old@example.test')`);
// חיבור ש"קורס" אחרי מספר פקודות, כמו שרת שנפל באמצע המיגרציה
const crashAfter = (count) => {
    let ran = 0;
    return { query: (s) => { if (ran++ >= count) throw new Error('crash'); return connection.query(s); } };
};
const schema = async () => {
    const [columns] = await connection.query(
        `SELECT table_name t, column_name c, column_type ty, is_nullable n FROM information_schema.columns
         WHERE table_schema = ? ORDER BY 1, ordinal_position`, [DB]);
    const [indexes] = await connection.query(
        `SELECT table_name t, index_name i, column_name c, non_unique u FROM information_schema.statistics
         WHERE table_schema = ? ORDER BY 1, 2, seq_in_index`, [DB]);
    return JSON.stringify({ columns, indexes });
};

test('015: מסומנת כניתנת להמשך, וכל ALTER עושה דבר אחד (דרישה של TiDB)', () => {
    assert.equal(isResumable(sql), true);
    assert.equal(statements.length, 6);
    for (const s of statements.filter(x => /^ALTER/i.test(x))) {
        assert.equal(s.match(/\b(ADD|MODIFY|DROP|CHANGE)\b/gi).length, 1, s);
    }
});

test('015: אחרי קריסה בכל אחת מהפקודות, ריצה חוזרת משלימה את המבנה והנתונים נשמרים', { skip }, async () => {
    await createOldUsers();
    // כל ריצה מתחילה מהתחלה, עוברת על מה שכבר בוצע, ונופלת פקודה אחת מאוחר יותר
    for (let count = 1; count < statements.length; count++) {
        await assert.rejects(runMigrationSql(crashAfter(count), sql), /crash/);
    }
    await runMigrationSql(connection, sql);
    const done = await schema();
    for (const name of ['google_sub', 'password_changed_at', 'uq_users_google_sub', 'uq_refresh_token_hash', 'uq_reset_token_hash']) {
        assert.ok(done.includes(name), name);
    }
    await runMigrationSql(connection, sql);
    assert.equal(await schema(), done, 'הרצה נוספת לא משנה כלום');

    const [rows] = await connection.query('SELECT username, password, email, google_sub FROM users');
    assert.deepEqual(rows.map(r => ({ ...r })), [{ username: 'old', password: 'old-hash', email: 'old@example.test', google_sub: null }]);
    const [[column]] = await connection.query(
        "SELECT is_nullable AS n FROM information_schema.columns WHERE table_schema = ? AND table_name = 'users' AND column_name = 'password'", [DB]);
    assert.equal(column.n, 'YES');
});

test('המריץ: שגיאה אמיתית לא נבלעת', { skip }, async () => {
    await assert.rejects(runMigrationSql(connection, '-- @resumable\nALTER TABLE no_such_table ADD COLUMN x INT;'), { code: 'ER_NO_SUCH_TABLE' });
});
