// =====================================================================
// כללי המפה האינטראקטיבית (שלב 12ג+12ד) — פונקציות "טהורות", בלי DB ובלי Express
// ---------------------------------------------------------------------
// מפה = רקע + תחנות (איורים) במסלול. לכל תחנה אחד מארבעה מצבים:
//   marker  — סימון קבוע במסלול
//   movable — חפץ זז: בלחיצה הוא מחליק הצידה וחושף משהו מתחתיו
//   locked  — חפץ נעול בקוד: נפתח דרך חלון המנעול הרגיל
//   audio   — תחנה שמשמיעה הקלטה בלחיצה (12ה)
// כל מה שנסתר (מה שמתחת לחפץ, הקוד והתוכן של חפץ נעול) עובר ל-secret.
// =====================================================================
import { validateLockInput } from './lockRules.js';

// האייקונים: קובצי PNG שקופים ב-public/assets/map-icons (חולצו מהאיורים שסופקו, ראו scripts/extract_map_assets.py)
export const MAP_ARTS = [
    'ship', 'compass', 'bottle', 'chest', 'rolledMap', 'scroll', 'key', 'lantern', 'wheel', 'anchor',
    'telescope', 'lighthouse', 'rope', 'oars', 'inkwell', 'quill', 'seal', 'coinBag', 'x','barrel','coins','openScroll'
];
// מפות הרקע המובנות: public/assets/maps/<name>.jpg
export const MAP_PRESETS = ['parchment', 'ocean', 'world'];
// שמות של המפות המצוירות הקודמות (לפני סבב התיקונים): מפה שנשמרה איתן ממשיכה לעבוד
export const LEGACY_PRESETS = { island: 'ocean', mountains: 'parchment', kingdom: 'world' };
export const BACKGROUND_KINDS = ['plain', 'preset', 'asset'];
export const STATION_MODES = ['marker', 'movable', 'locked', 'audio'];
export const SLIDE_DIRECTIONS = ['right', 'left', 'up', 'down'];
export const UNDER_TYPES = ['scroll', 'code', 'x'];      // מה מתחת לחפץ זז
export const MAX_STATIONS = 12;
export const MIN_SIZE = 6;
export const MAX_SIZE = 30;
const MAX_LABEL = 40;
export const MAX_BENDS = 8;          // נקודות עיקול לכל קטע שביל (ליטושי 12ג-12ה)
const MAX_HINT = 120;
const MAX_UNDER_TEXT = 2000;
const STATION_ID = /^[a-z0-9]{1,16}$/;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round1 = (n) => Math.round(n * 10) / 10;

/**
 * בודק את המפה שהמפתחת שלחה (body.map) ומחזיר:
 *   config — גלוי לדפדפן: רקע, שביל, ולכל תחנה מיקום, איור, תווית, מצב, כיוון, והגדרות מנעול בלי הקוד
 *   secret — { stations: { [id]: { under } | { code, reveal } } }
 *   backgroundAssetId — אם נבחרה תמונה מהמאגר (הבקר מוסיף את הכתובת שלה)
 * או { error } בעברית.
 */
export const validateMapInput = (map = {}) => {
    // --- רקע ---
    const bg = map.background || {};
    if (!BACKGROUND_KINDS.includes(bg.kind)) return { error: 'יש לבחור רקע למפה: קלף חלק, מפה מאוירת או תמונה' };
    const background = { kind: bg.kind };
    let backgroundAssetId = null;
    if (bg.kind === 'preset') {
        const preset = LEGACY_PRESETS[bg.preset] || bg.preset;
        if (!MAP_PRESETS.includes(preset)) return { error: 'יש לבחור אחת ממפות הרקע' };
        background.preset = preset;
    }
    if (bg.kind === 'asset') {
        backgroundAssetId = Number(bg.asset_id);
        if (!(Number.isInteger(backgroundAssetId) && backgroundAssetId > 0)) return { error: 'יש לבחור או להעלות תמונה לרקע המפה' };
        background.asset_id = backgroundAssetId;
    }

    // --- תחנות ---
    const input = Array.isArray(map.stations) ? map.stations : [];
    if (input.length === 0) return { error: 'יש להניח על המפה לפחות איור אחד' };
    if (input.length > MAX_STATIONS) return { error: `אפשר עד ${MAX_STATIONS} איורים במפה` };

    const ids = new Set();
    const stations = [];
    const secretStations = {};
    const audioAssetIds = [];           // לתחנות שמע: הבקר מוסיף את כתובת הקובץ

    for (const [index, s] of input.entries()) {
        const n = index + 1;
        const id = String(s.id || '');
        if (!STATION_ID.test(id) || ids.has(id)) return { error: `מזהה לא תקין לתחנה ${n}` };
        ids.add(id);
        if (!MAP_ARTS.includes(s.art)) return { error: `איור לא מוכר בתחנה ${n}` };
        const x = Number(s.x), y = Number(s.y), size = Number(s.size);
        if (![x, y, size].every(Number.isFinite)) return { error: `מיקום לא תקין בתחנה ${n}` };
        if (!STATION_MODES.includes(s.mode)) return { error: `יש לבחור התנהגות לתחנה ${n}` };

        const station = {
            id,
            art: s.art,
            x: round1(clamp(x, 0, 100)),
            y: round1(clamp(y, 0, 100)),
            size: round1(clamp(size, MIN_SIZE, MAX_SIZE)),
            label: String(s.label || '').trim().slice(0, MAX_LABEL),
            mode: s.mode
        };

        // סיבוב האיור במעלות (ליטושי 12ג-12ה). 0 לא נשמר, כך שמפה ישנה נשארת זהה
        const rotation = Math.round(clamp(Number(s.rotation) || 0, -180, 180));
        if (rotation) station.rotation = rotation;

        // עיקול השביל מהתחנה הזו לבאה: נקודות (באחוזים) שהשביל עובר דרכן, לפי הסדר.
        // bends = כמה נקודות (חדש). curve = נקודה אחת (פורמט קודם), ממשיך להתקבל
        const point = (p) => (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
            ? { x: round1(clamp(Number(p.x), -20, 120)), y: round1(clamp(Number(p.y), -20, 120)) }
            : null);
        if (Array.isArray(s.bends)) {
            const bends = s.bends.slice(0, MAX_BENDS).map(point).filter(Boolean);
            if (bends.length) station.bends = bends;
        } else if (point(s.curve)) {
            station.bends = [point(s.curve)];
        }

        if (s.mode === 'audio') {
            const assetId = Number(s.audio?.asset_id);
            if (!(Number.isInteger(assetId) && assetId > 0)) return { error: `יש לבחור הקלטה או קובץ שמע לתחנה ${n}` };
            station.audio = { asset_id: assetId };
            audioAssetIds.push(assetId);
        }

        if (s.mode === 'movable') {
            if (!SLIDE_DIRECTIONS.includes(s.direction)) return { error: `יש לבחור לאן החפץ זז בתחנה ${n}` };
            station.direction = s.direction;
            const under = s.under || {};
            if (!UNDER_TYPES.includes(under.type)) return { error: `יש לבחור מה מסתתר מתחת לחפץ בתחנה ${n}` };
            const text = String(under.text || '').trim();
            if (under.type !== 'x' && !text) return { error: `יש לכתוב את מה שמסתתר מתחת לחפץ בתחנה ${n}` };
            if (text.length > MAX_UNDER_TEXT) return { error: `הטקסט בתחנה ${n} ארוך מדי` };
            secretStations[id] = {
                under: { type: under.type, title: String(under.title || '').trim().slice(0, 80), text }
            };
        }

        if (s.mode === 'locked') {
            // אותה בדיקה בדיוק כמו מנעול קודן רגיל (סוג, סט, אורך, קוד ותוכן)
            const lock = validateLockInput({ config: s.lock || {}, secret: { code: s.code, reveal: s.reveal } });
            if (lock.error) return { error: `תחנה ${n}: ${lock.error}` };
            station.lock = { ...lock.config, hint: String(s.lock?.hint || '').trim().slice(0, MAX_HINT) };
            secretStations[id] = lock.secret;
        }

        stations.push(station);
    }

    return {
        config: { background, showPath: !!map.showPath, stations },
        secret: { stations: secretStations },
        backgroundAssetId,
        audioAssetIds
    };
};

export const findStation = (config, stationId) =>
    (config?.stations || []).find(s => s.id === stationId) || null;

/**
 * תיבת נגינה (אלמנט 'audio', 12ה): קובץ שמע מהמאגר, וכותרת לנגן.
 * מחזיר { config, assetId } או { error }. הכתובת מתווספת בבקר.
 */
export const validateAudioInput = (input = {}) => {
    const assetId = Number(input.asset_id);
    if (!(Number.isInteger(assetId) && assetId > 0)) return { error: 'יש לבחור, להעלות או להקליט קובץ שמע' };
    // מנגינת רקע להקלטה (ליטושי 12ג-12ה): אופציונלית. ריק = בלי מנגינה. הבקר מוודא שזו מנגינת אווירה
    const bedId = Number(input.bed_asset_id);
    const bedAssetId = Number.isInteger(bedId) && bedId > 0 ? bedId : null;
    const config = { asset_id: assetId, title: String(input.title || '').trim().slice(0, 80) };
    if (bedAssetId) config.bed_asset_id = bedAssetId;
    return { config, assetId, bedAssetId };
};
