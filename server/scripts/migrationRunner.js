// הרצת קובץ מיגרציה אחד. נפרד מ-migrate.js כדי שאפשר יהיה לבדוק אותו (tests/migration015.test.js).
//
// קובץ עם השורה "-- @resumable" רץ פקודה אחר פקודה, וממשיך גם אם ריצה קודמת נעצרה באמצע:
// פקודות DDL (כמו ALTER) נשמרות מיד ואי אפשר לבטל אותן ב-rollback, לא ב-MySQL ולא ב-TiDB.
// "עמודה כבר קיימת" ו"אינדקס כבר קיים" נחשבים "כבר בוצע". כל שגיאה אחרת עוצרת את המיגרציה.
// חוקים לקובץ כזה: כל ALTER עושה דבר אחד בלבד, וכל פקודה מסתיימת ב-; בסוף שורה.
const ALREADY_DONE = new Set(['ER_DUP_FIELDNAME', 'ER_DUP_KEYNAME']);

export const isResumable = (sql) => /^-- @resumable\s*$/m.test(sql);

export const splitStatements = (sql) => sql
    .split(/\r?\n/).filter(line => !line.trim().startsWith('--')).join('\n')
    .split(/;[ \t]*(?:\n|$)/).map(s => s.trim()).filter(Boolean);

export const runMigrationSql = async (connection, sql) => {
    if (!isResumable(sql)) {
        await connection.query(sql);
        return;
    }
    for (const statement of splitStatements(sql)) {
        try {
            await connection.query(statement);
        } catch (err) {
            if (!ALREADY_DONE.has(err.code)) throw err;
        }
    }
};
