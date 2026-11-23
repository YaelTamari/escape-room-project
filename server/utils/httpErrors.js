// מרכז את הטיפול בשגיאות שרת: הפרטים המלאים נרשמים ביומן השרת בלבד,
// והלקוח מקבל הודעה כללית, בלי פרטי SQL או מבנה פנימי.
export const sendServerError = (res, err, publicMessage = 'אירעה שגיאה בשרת, נסו שוב מאוחר יותר') => {
    console.error(`[${new Date().toISOString()}] ${publicMessage}:`, err);
    res.status(500).json({ success: false, message: publicMessage });
};
