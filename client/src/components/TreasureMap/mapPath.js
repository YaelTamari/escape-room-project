// =====================================================================
// השביל המקווקו בין התחנות (סבב תיקונים 12ג+12ד)
// ---------------------------------------------------------------------
// כל קטע בין שתי תחנות עובר דרך נקודות עיקול שהמפתחת מוסיפה (לחיצה כפולה על הקו) וגוררת בעורך.
// בלי נקודות: עיקול קל אוטומטי. נקודה אחת: Bézier ריבועית. כמה נקודות: Catmull-Rom חלקה.
//
// החשבון נעשה ביחידות "אחידות": רוחב המפה = 100, גובה = 75 (יחס 4:3), כך שעיגול נשאר עיגול.
// מיקומי התחנות נשמרים באחוזים (x, y), ולכן y ביחידות = y% × 0.75.
// =====================================================================

export const MAP_W = 100;
export const MAP_H = 75;
const toUnits = (x, y) => [x, (y * MAP_H) / 100];
const toPercent = ([x, y]) => ({ x, y: (y * 100) / MAP_H });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const fmt = (p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;

// רדיוס האייקון ביחידות: חצי מהרוחב, קצת פחות (לאייקון יש שוליים שקופים)
const iconRadius = (station) => (station.size / 2) * 0.82;

/** נקודות העיקול השמורות של קטע: bends (כמה נקודות) או curve (נקודה אחת, פורמט קודם) */
export const segmentBends = (station) => (station.bends?.length ? station.bends : station.curve ? [station.curve] : []);

// עקומה חלקה שעוברת דרך כל הנקודות (Catmull-Rom), כרצף של עקומות Bézier מעוקבות (C)
const smoothThrough = (points) => {
    let d = '';
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] || points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] || p2;
        const c1 = add(p1, mul(sub(p2, p0), 1 / 6));
        const c2 = sub(p2, mul(sub(p3, p1), 1 / 6));
        d += ` C${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`;
    }
    return d;
};

/**
 * הגיאומטריה של כל קטע:
 *   handle — נקודת האחיזה האוטומטית (באחוזים) באמצע הקטע, כשאין נקודות עיקול שמורות
 *   bends  — נקודות העיקול השמורות (באחוזים). השביל עובר דרך כולן, לפי הסדר
 *   d      — הקטע כנתיב SVG, אחרי שקוצר משני הצדדים לפי רדיוס האייקונים
 * בלי עיקול שמור, הקטע מתעקל מעט לסירוגין לכל צד, כך שהשביל נראה "מצויר ביד".
 * נקודה אחת: עקומה ריבועית (Q) שעוברת בדיוק דרכה. כמה נקודות: עקומה חלקה דרך כולן.
 */
export const pathSegments = (stations) => {
    const segments = [];
    for (let i = 0; i < stations.length - 1; i++) {
        const a = stations[i];
        const b = stations[i + 1];
        const p0 = toUnits(a.x, a.y);
        const p1 = toUnits(b.x, b.y);
        const mid = mul(add(p0, p1), 0.5);
        const span = len(sub(p1, p0));
        const bends = segmentBends(a);

        const r0 = iconRadius(a);
        const r1 = iconRadius(b);
        const visible = span > r0 + r1 + 1.5;
        let d = '';
        let handle = null;

        if (bends.length <= 1) {
            let through;
            if (bends.length === 1) {
                through = toUnits(bends[0].x, bends[0].y);
            } else {
                const dir = unit(sub(p1, p0));
                const normal = [-dir[1], dir[0]];
                through = add(mid, mul(normal, span * 0.12 * (i % 2 === 0 ? 1 : -1)));
                handle = toPercent(through);
            }
            // נקודת הבקרה מחושבת כך שהעקומה עוברת בדיוק דרך הנקודה:
            // B(0.5) = (P0 + 2C + P1) / 4 = H   ⇒   C = 2H − (P0 + P1) / 2
            const control = sub(mul(through, 2), mid);
            // קיצור הקצוות: השביל מתחיל ונגמר בשולי האייקון ולא עובר דרכו
            const start = add(p0, mul(unit(sub(control, p0)), r0));
            const end = add(p1, mul(unit(sub(control, p1)), r1));
            if (visible) d = `M${fmt(start)} Q${fmt(control)} ${fmt(end)}`;
        } else {
            const inner = bends.map(p => toUnits(p.x, p.y));
            const start = add(p0, mul(unit(sub(inner[0], p0)), r0));
            const end = add(p1, mul(unit(sub(inner[inner.length - 1], p1)), r1));
            if (visible) d = `M${fmt(start)}${smoothThrough([start, ...inner, end])}`;
        }

        segments.push({ index: i, handle, bends, d });
    }
    return segments;
};

/**
 * איפה להכניס נקודת עיקול חדשה (בלחיצה כפולה על הקו): בין שתי הנקודות שהתוספת "מאריכה" הכי מעט.
 * מחזיר את רשימת הנקודות החדשה של הקטע.
 */
export const insertBend = (stations, index, point) => {
    const a = stations[index];
    const b = stations[index + 1];
    const chain = [{ x: a.x, y: a.y }, ...segmentBends(a), { x: b.x, y: b.y }].map(p => toUnits(p.x, p.y));
    const q = toUnits(point.x, point.y);
    let best = 1;
    let bestCost = Infinity;
    for (let k = 1; k < chain.length; k++) {
        const cost = len(sub(chain[k - 1], q)) + len(sub(q, chain[k])) - len(sub(chain[k - 1], chain[k]));
        if (cost < bestCost) { bestCost = cost; best = k; }
    }
    const bends = [...segmentBends(a)];
    bends.splice(best - 1, 0, point);
    return bends;
};

/** המרה של מיקום עכבר על המפה (באחוזים) — לשימוש בגרירת נקודת האחיזה */
export const clampPercent = (n) => Math.min(120, Math.max(-20, n));

// מזהה קצר ואקראי לתחנה חדשה (אותיות קטנות וספרות, כמו שהשרת דורש)
export const newStationId = () => Math.random().toString(36).slice(2, 10);

export const parseJson = (value) => {
    if (!value) return null;
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return null; }
};
