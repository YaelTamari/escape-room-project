// מריץ את קובצי ה-SQL שבתיקיית migrations לפי סדר מספרי, כל קובץ פעם אחת בלבד.
// הקבצים שכבר רצו נרשמים בטבלה schema_migrations.
// הרצה: npm run migrate
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbConnectionOptions } from '../config/dbOptions.js';
import { runMigrationSql } from './migrationRunner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

async function migrate() {
    const connection = await mysql.createConnection({
        ...dbConnectionOptions(), // כולל פורט ו-SSL לענן
        charset: 'utf8mb4',
        multipleStatements: true
    });

    try {
        await connection.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name VARCHAR(255) PRIMARY KEY,
                run_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        const [doneRows] = await connection.query('SELECT name FROM schema_migrations');
        const done = new Set(doneRows.map(row => row.name));

        const files = fs.readdirSync(MIGRATIONS_DIR)
            .filter(file => file.endsWith('.sql'))
            .sort();

        const pending = files.filter(file => !done.has(file));
        if (pending.length === 0) {
            console.log('✔ אין מיגרציות חדשות להרצה.');
            return;
        }

        for (const file of pending) {
            const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
            console.log(`▶ מריץ ${file}...`);
            await connection.beginTransaction();
            try {
                await runMigrationSql(connection, sql);
                await connection.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
                await connection.commit();
                console.log(`✔ ${file} הושלם`);
            } catch (err) {
                await connection.rollback();
                throw new Error(`המיגרציה ${file} נכשלה: ${err.message}`);
            }
        }
    } finally {
        await connection.end();
    }
}

migrate().catch(err => {
    console.error('✖', err.message);
    process.exit(1);
});
