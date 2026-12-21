// הגדרות החיבור ל-MySQL, במקום אחד: לשרת (config/db.js), למיגרציות ולסקריפטים.
//
// מקומית מספיקים DB_HOST / DB_USER / DB_PASSWORD / DB_NAME.
// בענן (TiDB Cloud, Aiven) צריך גם:
//   DB_PORT    — למשל 4000 ב-TiDB, או הפורט ש-Aiven נותן
//   DB_SSL=true — חיבור מוצפן (חובה בשני השירותים)
//   DB_SSL_CA  — אופציונלי: תוכן תעודת ה-CA (PEM) כשהשירות דורש אותה (Aiven). אפשר עם \n במקום ירידות שורה
export const dbConnectionOptions = () => {
    const options = {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    };

    if (/^(1|true|yes)$/i.test(process.env.DB_SSL || '')) {
        options.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
        if (process.env.DB_SSL_CA) options.ssl.ca = process.env.DB_SSL_CA.replace(/\n/g, '\n');
    }
    return options;
};
