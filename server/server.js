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
const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// CORS: בפיתוח פתוח לכל מקור. באוויר: רק הכתובות שב-CLIENT_ORIGIN (מופרדות בפסיק), כדי שאתר זר
// לא יוכל לשלוח בקשות API מהדפדפן של המשתמשים שלנו
const allowedOrigins = (process.env.CLIENT_ORIGIN || '').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined));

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

app.get('/api/health', (req, res) => {
    res.json({ status: "Server is running perfectly with Rooms and Auth!" });
});

// כתובת שלא קיימת (404), ואחריה הטיפול המרכזי בשגיאות (ראו middleware/errorHandler.js)
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server is flying on port ${PORT} with MVC Architecture!`);
});
