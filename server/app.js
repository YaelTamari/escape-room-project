import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import questionRoutes from './routes/questionRoutes.js';  
import gameRoutes from './routes/gameRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import roomElementRoutes from './routes/roomElementRoutes.js';
import userRoutes from './routes/userRoutes.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { notFound, errorHandler } from './middleware/errorHandler.js';

dotenv.config();

// app.js: הגדרת האפליקציה בלבד (נתיבים, middleware), בלי listen.
// כך הבדיקות (tests/) יכולות להריץ אותה על פורט אקראי, ו-server.js רק מפעיל אותה.
const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CORS: בפיתוח פתוח לכל מקור. באוויר: רק הכתובות שב-CLIENT_ORIGIN (מופרדות בפסיק), כדי שאתר זר
// לא יוכל לשלוח בקשות API מהדפדפן של המשתמשים שלנו
const allowedOrigins = (process.env.CLIENT_ORIGIN || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
// credentials: הדפדפן שולח את עוגיית החיבור (refresh) גם כשהלקוח פונה ישירות לשרת (פיתוח בלי proxy).
// באתר החי נתיבי /api/auth עוברים דרך ה-proxy של Vercel, ולכן העוגייה שם first-party.
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins, credentials: true } : { origin: true, credentials: true }));

// מאחורי שרת proxy (Nginx, Render, Railway...): בלי זה כל המשתמשים נראים עם אותה כתובת IP,
// והגבלת הניסיונות בהתחברות הייתה חוסמת את כולם יחד
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.disable('x-powered-by');
app.use(express.json());
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets')));
app.use('/api/rooms', roomElementRoutes);

app.use('/api/auth', authRoutes); 
app.use('/api/rooms', roomRoutes); 
app.use('/api/rooms', questionRoutes);
app.use('/api/game', gameRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/users', userRoutes);

// בדיקת חיים קלה: בלי DB ובלי מידע רגיש. הלקוח משתמש בה כדי לדעת אם השרת ב-Render "התעורר".
// no-store: שאף דפדפן או Service Worker לא יחזיר תשובה ישנה מהמטמון
app.get('/api/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ status: "Server is running perfectly with Rooms and Auth!" });
});

// כתובת שלא קיימת (404), ואחריה הטיפול המרכזי בשגיאות (ראו middleware/errorHandler.js)
app.use(notFound);
app.use(errorHandler);

export default app;
