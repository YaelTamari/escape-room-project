// =====================================================================
// שמות האייקונים ומפות הרקע, והכתובות שלהם בשרת
// (קובץ JS נפרד מהקומפוננטות, כדי שקובצי ה-JSX ייצאו רק קומפוננטות)
// =====================================================================
import { assetUrl } from '../../config';

// 19 האייקונים (PNG שקוף ב-server/public/assets/map-icons). הסדר = הסדר בפלטה של העורך
export const ART_LABELS = {
    ship: 'אונייה',
    compass: 'מצפן',
    bottle: 'בקבוק עם מגילה',
    chest: 'תיבת אוצר',
    rolledMap: 'מפה מגולגלת',
    scroll: 'מגילה',
    key: 'מפתח זהב',
    lantern: 'עששית',
    wheel: 'הגה ספינה',
    anchor: 'עוגן',
    telescope: 'טלסקופ',
    lighthouse: 'מגדלור',
    rope: 'חבל',
    oars: 'משוטים',
    inkwell: 'קסת דיו',
    quill: 'נוצת כתיבה',
    seal: 'חותם שעווה',
    coinBag: 'שק מטבעות',
    x: 'X אדום',
    barrel: 'חבית',
    coins: 'מטבעות',
    openScroll: 'מגילה פתוחה'
};

export const ART_KEYS = Object.keys(ART_LABELS);

export const iconUrl = (name) => assetUrl(`/assets/map-icons/${ART_LABELS[name] ? name : 'x'}.png`);

// מפות הרקע המובנות (server/public/assets/maps)
export const PRESET_LABELS = {
    parchment: 'קלף ושרטוטים',
    ocean: 'חופים ושושנות רוחות',
    world: 'העולם הישן'
};

// השמות של המפות המצוירות הקודמות: מפה ישנה ממשיכה להציג רקע
const LEGACY_PRESETS = { island: 'ocean', mountains: 'parchment', kingdom: 'world' };
export const normalizePreset = (preset) => LEGACY_PRESETS[preset] || (PRESET_LABELS[preset] ? preset : 'parchment');

export const presetUrl = (preset) => assetUrl(`/assets/maps/${normalizePreset(preset)}.jpg`);
