// =====================================================================
// טיוטת הפנס בעורך (12ז): מבנה, טעינה מאלמנט קיים, בדיקה ושליחה לשרת
// (קובץ JS נפרד, כי קובץ של קומפוננטה צריך לייצא רק קומפוננטות)
// =====================================================================
import { newStationId, parseJson } from '../TreasureMap/mapPath';
import { presetUrl } from '../TreasureMap/mapLabels';
import { assetUrl } from '../../config';

export const MAX_CLUES = 6;
export const MIN_BEAM = 10;
export const MAX_BEAM = 35;

export const LIGHT_LABELS = { warm: 'פנס חם', uv: 'אור UV' };

export const newClue = (kind, index) => ({
    id: newStationId(),
    kind,                                   // 'text' | 'icon'
    text: kind === 'text' ? '' : undefined,
    art: kind === 'icon' ? 'x' : undefined,
    // רמזים חדשים נכנסים קרוב למרכז, כל אחד קצת בצד
    x: 30 + (index % 3) * 20,
    y: 35 + Math.floor(index / 3) * 25,
    size: kind === 'text' ? 7 : 10,
    rotation: 0
});

// חפצי התפאורה (server/public/assets/props/<key>.png), בסדר של הפלטה בעורך
export const MAX_PROPS = 8;
export const PROP_LABELS = {
    cabinet: 'ארון',
    bookshelf: 'מדף ספרים',
    chest: 'תיבה',
    candle: 'נר',
    window: 'חלון',
    lantern: 'פנס תלוי',
    barrel: 'חבית',
    scroll: 'מגילה'
};

// שלוש שכבות של חדר בריחה אמיתי (role):
// decor   = תפאורה בלבד · stamp = הטבעת אלמנט על חפץ · movable = חפץ זז שמסתיר פריט או רמז
export const PROP_ROLE_OPTIONS = [
    { id: 'decor', label: 'תפאורה', icon: 'candle' },
    { id: 'stamp', label: 'הטבעת אלמנט על חפץ', icon: 'InkAndQuill' },
    { id: 'movable', label: 'חפץ זז שמסתיר פריט/רמז', icon: 'magnifyingGlass' }
];
export const SLIDE_LABELS = { left: 'שמאלה', right: 'ימינה', up: 'למעלה' };

// צבעי דיו מוכנים לטקסט חרוט (וגם בחירת צבע חופשית בעורך)
export const INK_PRESETS = [
    { color: '#1a120b', label: 'פחם שחור' },
    { color: '#3b2314', label: 'דיו חום כהה' },
    { color: '#8b1e1e', label: 'ארגמן' },
    { color: '#f0c75e', label: 'זהב' },
    { color: '#ffffff', label: 'לבן זוהר' }
];

// גבולות כמו בשרת (flashlightRules.js)
export const MIN_MARK_SCALE = 3;
export const MAX_MARK_SCALE = 120;
export const MAX_MARK_OFFSET = 60;
export const MIN_PROP_SIZE = 3;
export const MAX_PROP_SIZE = 45;

// סימון (הטבעה או פריט מוסתר): סמל או טקסט, מיקום על החפץ, גודל באחוזים מהחפץ וצבע לטקסט
const emptyMark = (art, scale) => ({ kind: 'icon', art, text: '', dx: 0, dy: 0, scale, color: '' });

export const newProp = (prop, index) => ({
    id: newStationId(),
    prop,
    role: 'decor',
    x: 20 + (index % 4) * 20,
    y: 60 - Math.floor(index / 4) * 25,
    size: prop === 'candle' || prop === 'scroll' ? 10 : 20,
    rotation: 0,
    // ההטבעה (למשל חותם שעווה על תיבה): היסט מהמרכז וגודל, באחוזים מהחפץ
    stamp: emptyMark('seal', 34),
    // מה שמסתתר מאחורי חפץ זז, ולאיזה כיוון הוא זז
    hidden: emptyMark('key', 55),
    slide: 'left'
});

/** חפץ מהשרת -> טיוטה מלאה (גם חפץ ישן עם role 'clue', שהפך ל"הטבעה") */
const normalizeProp = (p) => {
    const role = p.role === 'clue' ? 'stamp' : p.role;
    const base = newProp(p.prop, 0);
    const oldClue = p.clue ? { kind: p.clue.kind, art: p.clue.art || 'seal', text: p.clue.text || '' } : {};
    return {
        ...base,
        ...p,
        role,
        stamp: { ...base.stamp, ...oldClue, ...(p.stamp || {}) },
        // פריט טקסט ישן בלי scale מקבל את הגודל שהיה לו קודם (35%), ולא את ברירת המחדל של סמל
        hidden: { ...base.hidden, ...(p.hidden?.kind === 'text' ? { scale: 35 } : {}), ...(p.hidden || {}) },
        slide: p.slide || 'left'
    };
};

/**
 * סימון על חפץ / מאחוריו, כ"רמז" במיקום ובגודל באחוזים מהבמה.
 * dx/dy ו-scale הם באחוזים מגודל החפץ (size = אחוז מרוחב הבמה). ב-y מכפילים ב-4/3,
 * כי הבמה ביחס 4:3 והגודל נמדד לפי הרוחב.
 */
const markClueOf = (prop, mark = {}, id, fallbackScale) => ({
    id,
    kind: mark.kind === 'text' ? 'text' : 'icon',
    text: mark.text,
    art: mark.art,
    color: mark.kind === 'text' ? mark.color || '' : '',
    x: prop.x + (prop.size * (mark.dx || 0)) / 100,
    y: prop.y + ((prop.size * (mark.dy || 0)) / 100) * (4 / 3),
    size: Math.max(0.5, (prop.size * (mark.scale || fallbackScale)) / 100),
    rotation: 0
});

export const stampClueOf = (prop) => markClueOf(prop, prop.stamp, `${prop.id}-stamp`, 34);
export const hiddenClueOf = (prop) => markClueOf(prop, prop.hidden, `${prop.id}-hidden`, prop.hidden?.kind === 'text' ? 35 : 55);

/** ההפך: מיקום על הבמה -> היסט מהחפץ (לגרירת הטבעה / פריט מוסתר בעורך) */
export const markOffsetFrom = (prop, x, y) => ({
    dx: Math.round(Math.min(MAX_MARK_OFFSET, Math.max(-MAX_MARK_OFFSET, ((x - prop.x) / prop.size) * 100))),
    dy: Math.round(Math.min(MAX_MARK_OFFSET, Math.max(-MAX_MARK_OFFSET, ((y - prop.y) / (prop.size * (4 / 3))) * 100)))
});

/** פנס חדש, או פנס קיים מ-config */
export const initialFlashlightDraft = (element) => {
    const config = parseJson(element?.config);
    if (!config?.clues) {
        return { surface: { kind: 'preset', preset: 'parchment' }, light: 'uv', beam: 18, clues: [], props: [] };
    }
    return {
        surface: config.surface, light: config.light, beam: config.beam, clues: config.clues,
        props: (config.props || []).map(normalizeProp)
    };
};

const isEmptyMark = (m) => m.kind === 'text' && !String(m.text || '').trim();

/** בדיקה בדפדפן לפני השמירה (השרת בודק שוב). מחזיר הודעת שגיאה או '' */
export const validateFlashlightDraft = (draft) => {
    if (draft.surface.kind === 'asset' && !draft.surface.asset_id) return 'יש לבחור או להעלות תמונה למשטח';
    const props = draft.props || [];
    if (draft.clues.length === 0 && !props.some(p => p.role !== 'decor')) {
        return 'יש להוסיף לפחות דבר אחד לגלות: רמז נסתר, הטבעה על חפץ, או חפץ זז שמסתיר משהו';
    }
    const empty = draft.clues.findIndex(c => c.kind === 'text' && !String(c.text || '').trim());
    if (empty >= 0) return `יש לכתוב את הטקסט של רמז ${empty + 1}`;
    const badStamp = props.find(p => p.role === 'stamp' && isEmptyMark(p.stamp));
    if (badStamp) return `יש לכתוב את החריטה על ה${PROP_LABELS[badStamp.prop]}`;
    const badHidden = props.find(p => p.role === 'movable' && isEmptyMark(p.hidden));
    if (badHidden) return `יש לכתוב מה מסתתר מאחורי ה${PROP_LABELS[badHidden.prop]}`;
    return '';
};

const markPayload = (m) => ({
    ...(m.kind === 'icon' ? { kind: 'icon', art: m.art } : { kind: 'text', text: m.text, ...(m.color ? { color: m.color } : {}) }),
    dx: m.dx, dy: m.dy, scale: m.scale
});

/** מה שנשלח לשרת (body.flashlight) */
export const flashlightPayload = (draft, title) => ({
    title,
    surface: draft.surface,
    light: draft.light,
    beam: draft.beam,
    clues: draft.clues.map(({ id, kind, text, art, x, y, size, rotation }) => ({ id, kind, text, art, x, y, size, rotation })),
    props: (draft.props || []).map(({ id, prop, role, x, y, size, rotation, stamp, hidden, slide }) => ({
        id, prop, role, x, y, size, rotation,
        ...(role === 'stamp' ? { stamp: markPayload(stamp) } : {}),
        ...(role === 'movable' ? { hidden: markPayload(hidden), slide } : {})
    }))
});

/** כתובת התמונה של המשטח (או null למגילה) */
export const surfaceImageUrl = (surface) => {
    if (surface?.kind === 'preset') return presetUrl(surface.preset);
    if (surface?.kind === 'asset' && surface.url) return assetUrl(surface.url);
    return null;
};
