// =====================================================================
// כללי הפנס / אור UV (שלב 12ז) — פונקציות "טהורות", בלי DB ובלי Express
// ---------------------------------------------------------------------
// פנס = משטח (תמונה מהמאגר, מפה מאוירת או מגילה) + מצב תאורה + 1–6 רמזים נסתרים.
// הרמזים נשמרים ב-config: זו חידת "חיפוש בחושך" ולא בדיקת קוד, ולכן אין בהם סוד שצריך להגן עליו בשרת
// (מי שפותח DevTools יכול לראות אותם, כמו שאפשר להדליק את האור בחדר אמיתי).
// =====================================================================
import { MAP_ARTS, MAP_PRESETS, LEGACY_PRESETS } from './mapRules.js';

export const SURFACE_KINDS = ['asset', 'preset', 'scroll'];
export const LIGHT_MODES = ['warm', 'uv'];
export const CLUE_KINDS = ['text', 'icon'];
export const MAX_CLUES = 6;
// חפצי תפאורה (public/assets/props/<key>.png): ארון, מדף ספרים, תיבה, נר, חלון, פנס, חבית, מגילה
export const PROP_KEYS = ['cabinet', 'bookshelf', 'chest', 'candle', 'window', 'lantern', 'barrel', 'scroll'];
// שלוש שכבות של חדר בריחה אמיתי:
// decor   = תפאורה בלבד (ארון, חלון, חבית...)
// stamp   = הטבעת אלמנט על חפץ: סמל מהמפה (חותם שעווה, מפתח...) או חריטה, שמוטבעים על פני החפץ ונחשפים באור
// movable = חפץ זז שמסתיר פריט או רמז: לחיצה עליו (כשהוא מואר) מזיזה אותו הצידה וחושפת את מה שמתחתיו
// 'clue' הוא השם הישן של stamp (לפני הסבב הזה), ומתקבל לתאימות
export const PROP_ROLES = ['decor', 'stamp', 'movable'];
const LEGACY_PROP_ROLES = { clue: 'stamp' };
export const SLIDE_DIRECTIONS = ['left', 'right', 'up'];
export const MAX_PROPS = 8;
export const MIN_BEAM = 10;          // רדיוס האלומה באחוזים מרוחב המשטח
export const MAX_BEAM = 35;
export const DEFAULT_BEAM = 18;
const MAX_CLUE_TEXT = 60;
const MAX_TITLE = 80;
const CLUE_ID = /^[a-z0-9]{1,16}$/;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round1 = (n) => Math.round(n * 10) / 10;

// גבולות הגודל וההיסט של הטבעה / פריט מוסתר (באחוזים מגודל החפץ).
// מינימום 3%: חותם שעווה זעיר על חלון או על פנס נראה אמיתי, ולא "מדבקה" גדולה
export const MIN_MARK_SCALE = 3;
export const MAX_MARK_SCALE = 120;
export const MAX_MARK_OFFSET = 60;
export const MIN_PROP_SIZE = 3;
export const MAX_PROP_SIZE = 45;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/**
 * סמל מהמפה או טקסט קצר (להטבעה על חפץ, או למה שמסתתר מאחורי חפץ זז),
 * עם מיקום על החפץ (dx, dy), גודל (scale) וצבע דיו לטקסט (color, אופציונלי).
 */
const validateMark = (m, what, defaultScale) => {
    let value;
    if (m.kind === 'icon') {
        if (!MAP_ARTS.includes(m.art)) return { error: `אייקון לא מוכר ב${what}` };
        value = { kind: 'icon', art: m.art };
    } else {
        const text = String(m.text || '').trim();
        if (!text) return { error: `יש לכתוב את הטקסט של ${what}` };
        if (text.length > MAX_CLUE_TEXT) return { error: `הטקסט של ${what} ארוך מדי (עד ${MAX_CLUE_TEXT} תווים)` };
        value = { kind: 'text', text };
        if (m.color !== undefined && m.color !== null && m.color !== '') {
            if (!HEX_COLOR.test(String(m.color))) return { error: `צבע לא תקין ב${what}` };
            value.color = String(m.color).toLowerCase();
        }
    }
    value.dx = round1(clamp(Number(m.dx) || 0, -MAX_MARK_OFFSET, MAX_MARK_OFFSET));
    value.dy = round1(clamp(Number(m.dy) || 0, -MAX_MARK_OFFSET, MAX_MARK_OFFSET));
    value.scale = round1(clamp(Number(m.scale) || defaultScale, MIN_MARK_SCALE, MAX_MARK_SCALE));
    return { value };
};

/**
 * בודק את הפנס שהמפתחת שלחה (body.flashlight). מחזיר { config, surfaceAssetId } או { error } בעברית.
 * surfaceAssetId: אם המשטח הוא תמונה מהמאגר (הבקר מוודא את הסוג ומוסיף את הכתובת)
 */
export const validateFlashlightInput = (input = {}) => {
    const surfaceIn = input.surface || {};
    if (!SURFACE_KINDS.includes(surfaceIn.kind)) return { error: 'יש לבחור משטח לפנס: תמונה, מפה מאוירת או מגילה' };
    const surface = { kind: surfaceIn.kind };
    let surfaceAssetId = null;
    if (surfaceIn.kind === 'asset') {
        surfaceAssetId = Number(surfaceIn.asset_id);
        if (!(Number.isInteger(surfaceAssetId) && surfaceAssetId > 0)) return { error: 'יש לבחור או להעלות תמונה למשטח' };
        surface.asset_id = surfaceAssetId;
    }
    if (surfaceIn.kind === 'preset') {
        const preset = LEGACY_PRESETS[surfaceIn.preset] || surfaceIn.preset;
        if (!MAP_PRESETS.includes(preset)) return { error: 'יש לבחור אחת ממפות האוצר' };
        surface.preset = preset;
    }

    if (!LIGHT_MODES.includes(input.light)) return { error: 'יש לבחור סוג תאורה: פנס חם או אור UV' };
    const beam = Math.round(clamp(Number(input.beam) || DEFAULT_BEAM, MIN_BEAM, MAX_BEAM));

    const list = Array.isArray(input.clues) ? input.clues : [];
    const propList = Array.isArray(input.props) ? input.props : [];
    if (list.length > MAX_CLUES) return { error: `אפשר עד ${MAX_CLUES} רמזים נסתרים` };
    if (propList.length > MAX_PROPS) return { error: `אפשר עד ${MAX_PROPS} חפצי תפאורה` };
    // חייב להיות לפחות דבר אחד לגלות: רמז חופשי, או חפץ עם רמז
    const roleOf = (p) => LEGACY_PROP_ROLES[p?.role] || p?.role;
    if (list.length === 0 && !propList.some(p => roleOf(p) === 'stamp' || roleOf(p) === 'movable')) {
        return { error: 'יש להוסיף לפחות דבר אחד לגלות: רמז נסתר, הטבעה על חפץ, או חפץ זז שמסתיר משהו' };
    }

    const ids = new Set();
    const clues = [];
    for (const [index, c] of list.entries()) {
        const n = index + 1;
        const id = String(c.id || '');
        if (!CLUE_ID.test(id) || ids.has(id)) return { error: `מזהה לא תקין לרמז ${n}` };
        ids.add(id);
        if (!CLUE_KINDS.includes(c.kind)) return { error: `סוג לא מוכר לרמז ${n}` };
        const x = Number(c.x), y = Number(c.y), size = Number(c.size);
        if (![x, y].every(Number.isFinite)) return { error: `מיקום לא תקין לרמז ${n}` };

        const clue = {
            id,
            kind: c.kind,
            x: round1(clamp(x, 0, 100)),
            y: round1(clamp(y, 0, 100)),
            size: round1(clamp(Number.isFinite(size) ? size : 8, 3, 25)),
            rotation: Math.round(clamp(Number(c.rotation) || 0, -180, 180))
        };
        if (c.kind === 'text') {
            const text = String(c.text || '').trim();
            if (!text) return { error: `יש לכתוב את הטקסט של רמז ${n}` };
            if (text.length > MAX_CLUE_TEXT) return { error: `הטקסט של רמז ${n} ארוך מדי (עד ${MAX_CLUE_TEXT} תווים)` };
            clue.text = text;
        } else {
            if (!MAP_ARTS.includes(c.art)) return { error: `אייקון לא מוכר ברמז ${n}` };
            clue.art = c.art;
        }
        clues.push(clue);
    }

    // --- חפצי תפאורה ---
    const props = [];
    for (const [index, p] of propList.entries()) {
        const n = index + 1;
        const id = String(p.id || '');
        if (!CLUE_ID.test(id) || ids.has(id)) return { error: `מזהה לא תקין לחפץ ${n}` };
        ids.add(id);
        if (!PROP_KEYS.includes(p.prop)) return { error: `חפץ לא מוכר (${n})` };
        const role = roleOf(p);
        if (!PROP_ROLES.includes(role)) return { error: `יש לבחור את סוג חפץ ${n}: תפאורה, הטבעה או חפץ זז` };
        const x = Number(p.x), y = Number(p.y);
        if (![x, y].every(Number.isFinite)) return { error: `מיקום לא תקין לחפץ ${n}` };
        const prop = {
            id,
            prop: p.prop,
            role,
            x: round1(clamp(x, 0, 100)),
            y: round1(clamp(y, 0, 100)),
            size: round1(clamp(Number(p.size) || 18, MIN_PROP_SIZE, MAX_PROP_SIZE)),
            rotation: Math.round(clamp(Number(p.rotation) || 0, -180, 180))
        };
        if (role === 'stamp') {
            // הטבעה: הסמל/החריטה על פני החפץ. dx/dy = היסט מהמרכז באחוזים מגודל החפץ, scale = גודל באחוזים מהחפץ
            const mark = validateMark(p.stamp || p.clue || {}, `ההטבעה על חפץ ${n}`, 34);
            if (mark.error) return mark;
            prop.stamp = mark.value;
        }
        if (role === 'movable') {
            const hidden = p.hidden || {};
            const mark = validateMark(hidden, `מה שמוסתר מאחורי חפץ ${n}`, hidden.kind === 'text' ? 35 : 55);
            if (mark.error) return mark;
            prop.hidden = mark.value;
            prop.slide = SLIDE_DIRECTIONS.includes(p.slide) ? p.slide : 'left';
        }
        props.push(prop);
    }

    return {
        config: {
            title: String(input.title || '').trim().slice(0, MAX_TITLE),
            surface,
            light: input.light,
            beam,
            clues,
            props
        },
        surfaceAssetId
    };
};
