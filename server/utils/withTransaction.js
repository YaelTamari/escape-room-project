import db from '../config/db.js';

// מריץ פעולה בתוך טרנזקציית DB על חיבור אחד מה-pool.
// אם הפעולה מצליחה: COMMIT. אם נזרקת שגיאה: ROLLBACK, והשגיאה ממשיכה הלאה.
// בכל מקרה החיבור חוזר ל-pool (finally), כדי שלא "ידלפו" חיבורים.
//
// שימוש:
//   const result = await withTransaction(async (conn) => {
//       await conn.query('UPDATE ...');
//       return something;
//   });
export const withTransaction = async (work) => {
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const result = await work(connection);
        await connection.commit();
        return result;
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
};
