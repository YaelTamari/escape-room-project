// =====================================================================
// טיוטת המפה בעורך: מבנה הנתונים, טעינה ממפה קיימת, בדיקה ושליחה לשרת
// (קובץ נפרד מ-MapEditor.jsx, כי קובץ של קומפוננטה צריך לייצא רק קומפוננטות)
// =====================================================================
import { newStationId, parseJson, segmentBends } from '../TreasureMap/mapPath';
import { ART_LABELS } from '../TreasureMap/mapLabels';
import { initialCode } from '../../utils/lockSymbols';

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export const newStation = (art, index) => ({
    id: newStationId(),
    art,
    // תחנות חדשות נכנסות קרוב למרכז, כל אחת קצת בצד, כדי שלא ייערמו זו על זו
    x: clamp(50 + ((index % 4) - 1.5) * 9, 8, 92),
    y: clamp(50 + (Math.floor(index / 4) - 1) * 12, 10, 90),
    size: 14,
    rotation: 0,          // סיבוב האיור במעלות (−180 עד 180)
    label: '',
    mode: 'marker',
    direction: 'right',
    under: { type: 'scroll', title: '', text: '' },
    lock: { variant: 'cylinder', symbolSet: 'digits', length: 3, hint: '' },
    code: initialCode('digits', 3),
    reveal: { type: 'text', title: '', text: '', asset_id: '' },
    audio: { asset_id: '', url: '', name: '' }
});

/** מפה ריקה למפה חדשה, או מפה קיימת: התחנות הגלויות (config) + הסודות שלהן (secret_content) */
export const initialMapDraft = (element) => {
    const config = parseJson(element?.config);
    const secret = parseJson(element?.secret_content) || {};
    if (!config?.stations) return { background: { kind: 'preset', preset: 'parchment' }, showPath: true, stations: [] };
    return {
        background: config.background || { kind: 'plain' },
        showPath: !!config.showPath,
        stations: config.stations.map((st, i) => {
            const base = newStation(st.art, i);
            const hidden = secret.stations?.[st.id] || {};
            const lock = { ...base.lock, ...(st.lock || {}) };
            // עיקול בפורמט הקודם (curve = נקודה אחת) הופך לרשימת נקודות (bends)
            const { curve, ...visible } = st;   // eslint-disable-line no-unused-vars
            return {
                ...base,
                ...visible,
                bends: segmentBends(st),
                lock,
                under: hidden.under || base.under,
                code: hidden.code || initialCode(lock.symbolSet, lock.length),
                reveal: hidden.reveal ? { ...hidden.reveal, asset_id: hidden.reveal.asset_id || '' } : base.reveal
            };
        })
    };
};

/** בדיקה בדפדפן לפני השמירה (השרת בודק שוב). מחזיר הודעת שגיאה או '' */
export const validateMapDraft = (draft) => {
    if (draft.background.kind === 'asset' && !draft.background.asset_id) return 'יש לבחור או להעלות תמונה לרקע המפה';
    if (draft.stations.length === 0) return 'יש להניח על המפה לפחות איור אחד';
    for (const [i, st] of draft.stations.entries()) {
        const n = `תחנה ${i + 1} (${st.label || ART_LABELS[st.art]})`;
        if (st.mode === 'movable' && st.under.type !== 'x' && !st.under.text.trim()) return `${n}: יש לכתוב מה מסתתר מתחת לחפץ`;
        if (st.mode === 'audio' && !st.audio?.asset_id) return `${n}: יש להקליט, להעלות או לבחור קובץ שמע`;
        if (st.mode === 'locked') {
            if (st.code.length !== st.lock.length) return `${n}: יש לקבוע את כל ${st.lock.length} הסמלים של הקוד`;
            if (st.reveal.type !== 'image' && !st.reveal.text.trim()) return `${n}: יש לכתוב מה ייחשף בפתיחה`;
            if (st.reveal.type === 'image' && !st.reveal.asset_id) return `${n}: יש לבחור תמונה שתיחשף`;
        }
    }
    return '';
};

/** מה שנשלח לשרת (body.map) */
export const mapDraftPayload = (draft) => ({
    background: draft.background,
    showPath: draft.showPath,
    stations: draft.stations.map(({ curve, ...st }) => ({   // eslint-disable-line no-unused-vars
        ...st,
        reveal: { ...st.reveal, asset_id: st.reveal.type === 'image' ? Number(st.reveal.asset_id) || null : null },
        audio: { asset_id: Number(st.audio?.asset_id) || null }
    }))
});

