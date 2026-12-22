import app from './app.js';

// נקודת הכניסה של השרת: מפעיל את האפליקציה שמוגדרת ב-app.js
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server is flying on port ${PORT} with MVC Architecture!`);
});
