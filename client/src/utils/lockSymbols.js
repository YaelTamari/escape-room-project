// סטי הסמלים של מנעול הקודן. חייבים להיות זהים ל-SYMBOL_SETS בשרת (server/services/lockRules.js),
// כי השרת בודק שכל סמל בקוד שייך לסט שנבחר.
export const SYMBOL_SETS = {
    digits: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
    // 22 האותיות בלי אותיות סופיות: בגלגל או בחוגה אין משמעות ל"סוף מילה"
    letters: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ', 'ק', 'ר', 'ש', 'ת'],
    symbols: ['moon', 'key', 'eye', 'flame', 'star', 'crown', 'heart', 'bow', 'book', 'skull', 'shield', 'sword']
};

export const SYMBOL_SET_LABELS = { digits: 'ספרות 0–9', letters: 'אותיות א׳–ת׳', symbols: 'סמלים עתיקים' };
export const VARIANT_LABELS = { cylinder: 'מנעול גלילים', compass: 'חוגת מצפן' };

// שמות הסמלים העתיקים בעברית (לקוראי מסך ולתוויות)
export const SYMBOL_NAMES = {
    moon: 'ירח', key: 'מפתח', eye: 'עין', flame: 'להבה', star: 'כוכב', crown: 'כתר',
    heart: 'לב', bow: 'חץ וקשת', book: 'ספר', skull: 'גולגולת', shield: 'מגן', sword: 'חרב'
};

export const symbolLabel = (symbol) => SYMBOL_NAMES[symbol] || symbol;

// ערך התחלתי לגלילים: הסמל הראשון בכל גלגל
export const initialCode = (symbolSet, length) => Array.from({ length }, () => SYMBOL_SETS[symbolSet][0]);

// כיוון הקריאה של הקוד: אותיות עבריות מימין לשמאל (האות הראשונה מימין),
// ספרות וסמלים משמאל לימין, כמו במנעול קומבינציה רגיל
export const codeDirection = (symbolSet) => (symbolSet === 'letters' ? 'rtl' : 'ltr');
