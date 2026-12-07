import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbConnectionOptions } from './dbOptions.js';

// טעינת משתני הסביבה מקובץ .env
dotenv.config();

// יצירת Pool (בריכת חיבורים) - הדרך היעילה ביותר לעבוד עם דאטה-בייס בשרת
const pool = mysql.createPool({
    ...dbConnectionOptions(), // כולל פורט ו-SSL לענן (ראו dbOptions.js)
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// ייצוא ה-pool כדי שכל המודלים (Models) יוכלו להשתמש בו לשאילתות
export default pool;