import React, { useEffect, useRef, useState } from 'react';
import ParchmentSurface from '../Parchment/ParchmentSurface';
import CodeLock from '../CodeLock/CodeLock';
import AntiqueLock from '../AntiqueLock/AntiqueLock';
import MapCanvas, { MapPin } from '../TreasureMap/MapCanvas';
import MapArt from '../TreasureMap/MapArt';
import AudioPicker from '../AudioPicker/AudioPicker';
import ImageGalleryPicker from '../ImageGalleryPicker/ImageGalleryPicker';
import { ART_KEYS, ART_LABELS, PRESET_LABELS, presetUrl, normalizePreset } from '../TreasureMap/mapLabels';
import { pathSegments, clampPercent, insertBend } from '../TreasureMap/mapPath';
import { newStation, clamp } from './mapDraft';
import { getAssets, uploadBackgroundImage } from '../../api/assetApi';
import { ACCEPTED_IMAGE_TYPES, prepareImageForUpload } from '../../utils/imageCompression';
import { SYMBOL_SET_LABELS, VARIANT_LABELS, initialCode } from '../../utils/lockSymbols';
import { assetUrl } from '../../config';
import audioEngine from '../../services/audioEngine';
import form from '../ElementEditor/ElementEditor.module.css';
import styles from './MapEditor.module.css';
import Icon from '../Icon/Icon';

const MAX_STATIONS = 12;
const LENGTHS = [3, 4, 5, 6];
const MODES = [
    { id: 'marker', label: 'סימון קבוע', icon: 'map' },
    { id: 'movable', label: 'חפץ זז', icon: 'chest' },
    { id: 'locked', label: 'נעול בקוד', icon: 'lock' }
];
// "שמע" הוסר מהעורך (ליטושי 12ג-12ה): שמע נשאר רק כתיבת נגינה בצד החדר.
// תחנת שמע ממפה ישנה עדיין מוצגת ונשמרת, ואפשר להחליף לה התנהגות
const LEGACY_AUDIO_MODE = { id: 'audio', label: 'שמע (ישן)', icon: 'mic' };
const MODE_LABELS = Object.fromEntries([...MODES, LEGACY_AUDIO_MODE].map(m => [m.id, m.label]));
const MAX_BENDS = 8;
const DIRECTIONS = [
    { id: 'right', label: 'ימינה ←' },      // החץ מצביע לכיוון התנועה על המסך
    { id: 'left', label: 'שמאלה →' },
    { id: 'up', label: 'למעלה ↑' },
    { id: 'down', label: 'למטה ↓' }
];
const UNDER_TYPES = [
    { id: 'scroll', label: 'מגילה', icon: 'scroll' },
    { id: 'code', label: 'קוד חרוט', icon: 'InkAndQuill' },
    { id: 'x', label: 'סימון X', icon: 'map' }
];
const REVEAL_TYPES = [
    { id: 'scroll', label: 'מגילה', icon: 'scroll' },
    { id: 'text', label: 'טקסט', icon: 'book' },
    { id: 'image', label: 'תמונה', icon: 'painting' }
];

const Segmented = ({ options, value, onChange, narrow = false }) => (
    <div className={form.segmented}>
        {options.map(o => (
            <button key={o.id} type="button" aria-pressed={value === o.id}
                className={`${form.segment} ${narrow ? form.segmentNarrow : ''} ${value === o.id ? form.segmentActive : ''}`}
                onClick={() => onChange(o.id)}>{o.icon && <Icon name={o.icon} size="xs" />} {o.label}</button>
        ))}
    </div>
);

/**
 * עורך המפה האינטראקטיבית: רקע, איורים שמניחים ומזיזים בגרירה, סדר המסלול, והגדרות לכל תחנה.
 * value: הטיוטה (initialMapDraft) · onChange(draft)
 */
const MapEditor = ({ value: draft, onChange }) => {
    const [selectedId, setSelectedId] = useState(draft.stations[0]?.id || '');
    const [images, setImages] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const canvasRef = useRef(null);
    const dragRef = useRef(null);
    const fileRef = useRef(null);

    // מפות שהועלו (סוג 'map', נפרד מרקעי החדרים). נטענות רק כשבוחרים "מפה משלי"
    useEffect(() => {
        if (draft.background.kind !== 'asset' || images.length) return;
        getAssets('map', 1, 40)
            .then(data => setImages(data.assets || []))
            .catch(() => setImages([]));
    }, [draft.background.kind, images.length]);

    const update = (patch) => onChange({ ...draft, ...patch });
    const setBackground = (background) => update({ background });
    const selected = draft.stations.find(st => st.id === selectedId) || null;
    const selectedIndex = draft.stations.findIndex(st => st.id === selectedId);

    const updateStation = (id, patch) => update({
        stations: draft.stations.map(st => (st.id === id ? { ...st, ...patch } : st))
    });

    const addStation = (art) => {
        if (draft.stations.length >= MAX_STATIONS) return;
        const station = newStation(art, draft.stations.length);
        update({ stations: [...draft.stations, station] });
        setSelectedId(station.id);
    };

    // נקודות עיקול שייכות לקטע "מהתחנה הזו לבאה". כשהשכנים מתחלפים, הן כבר לא מתאימות, ולכן מתאפסות
    const withoutCurves = (stations, indexes) => stations.map((st, i) => (
        indexes.includes(i) && st.bends?.length ? { ...st, bends: [] } : st
    ));

    const removeStation = (id) => {
        const index = draft.stations.findIndex(st => st.id === id);
        const stations = withoutCurves(draft.stations.filter(st => st.id !== id), [index - 1]);
        update({ stations });
        if (id === selectedId) setSelectedId(stations[0]?.id || '');
    };

    // ▲ / ▼: הסדר ברשימה הוא סדר המסלול (והשביל עובר לפיו)
    const moveInOrder = (index, delta) => {
        const target = index + delta;
        if (target < 0 || target >= draft.stations.length) return;
        let stations = [...draft.stations];
        [stations[index], stations[target]] = [stations[target], stations[index]];
        const low = Math.min(index, target);
        stations = withoutCurves(stations, [low - 1, low, low + 1]);
        update({ stations });
    };

    // --- גרירה על המפה (עכבר ומגע) ---
    const pointToPercent = (e) => {
        const rect = canvasRef.current.getBoundingClientRect();
        return {
            x: Math.round(clamp(((e.clientX - rect.left) / rect.width) * 1000, 0, 1000)) / 10,
            y: Math.round(clamp(((e.clientY - rect.top) / rect.height) * 1000, 0, 1000)) / 10
        };
    };
    const onPinDown = (e, id) => {
        e.preventDefault();
        setSelectedId(id);
        dragRef.current = id;
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onPinMove = (e, id) => {
        if (dragRef.current !== id) return;
        updateStation(id, pointToPercent(e));
    };
    const onPinUp = () => { dragRef.current = null; };

    // --- נקודות עיקול על השביל ---
    // כל קטע (מתחנה index לבאה) עובר דרך רשימת נקודות (bends). גוררים נקודה כדי לעקל,
    // לחיצה כפולה על הקו מוסיפה נקודה, ולחיצה כפולה על נקודה מוחקת אותה.
    // בלי נקודות מוצגת "נקודה ריקה" באמצע הקטע: גרירה שלה יוצרת את הנקודה הראשונה.
    const handleDragRef = useRef(null);
    const eventToPercent = (e) => {
        const rect = canvasRef.current.getBoundingClientRect();
        return {
            x: Math.round(clampPercent(((e.clientX - rect.left) / rect.width) * 100) * 10) / 10,
            y: Math.round(clampPercent(((e.clientY - rect.top) / rect.height) * 100) * 10) / 10
        };
    };
    const setBends = (index, bends) => updateStation(draft.stations[index].id, { bends });
    const onHandleDown = (e, index, k) => {
        e.preventDefault();
        e.stopPropagation();
        handleDragRef.current = `${index}:${k}`;
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onHandleMove = (e, index, k) => {
        if (handleDragRef.current !== `${index}:${k}`) return;
        const bends = [...(draft.stations[index].bends || [])];
        bends[k] = eventToPercent(e);
        setBends(index, bends);
    };
    const onHandleUp = () => { handleDragRef.current = null; };
    const addBend = (index, point) => {
        const current = draft.stations[index].bends || [];
        if (current.length >= MAX_BENDS) return;
        setBends(index, insertBend(draft.stations, index, point));
    };
    const removeBend = (index, k) => setBends(index, (draft.stations[index].bends || []).filter((_, j) => j !== k));
    // מקלדת: חיצים מזיזים את התחנה הנבחרת באחוז אחד (Shift = חמישה)
    const onPinKey = (e, st) => {
        const step = e.shiftKey ? 5 : 1;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (!moves[e.key]) return;
        e.preventDefault();
        updateStation(st.id, { x: clamp(st.x + moves[e.key][0], 0, 100), y: clamp(st.y + moves[e.key][1], 0, 100) });
    };

    const handleUpload = async (file) => {
        if (!file) return;
        setUploading(true);
        setUploadError('');
        try {
            const prepared = await prepareImageForUpload(file);
            const res = await uploadBackgroundImage(prepared, undefined, 'map');
            setImages(prev => [res.asset, ...prev.filter(a => a.id !== res.asset.id)]);
            setBackground({ kind: 'asset', asset_id: res.asset.id, url: res.asset.file_url });
        } catch (err) {
            setUploadError(err?.message || 'ההעלאה נכשלה, נסו שוב');
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const playClick = () => { audioEngine.unlock(); audioEngine.playSfx('lockClick'); };

    // שינוי סוג / סט / אורך של מנעול מאפס את הקוד שלו (קוד ישן כבר לא בהכרח חוקי)
    const changeLock = (st, patch) => {
        const lock = { ...st.lock, ...patch };
        const resetsCode = 'variant' in patch || 'symbolSet' in patch || 'length' in patch;
        updateStation(st.id, {
            lock,
            code: resetsCode ? (lock.variant === 'compass' ? [] : initialCode(lock.symbolSet, lock.length)) : st.code
        });
    };

    return (
        <div className={styles.layout}>
            {/* === תצוגה: לוח הקלף עם האיורים === */}
            <div className={styles.board}>
                <p className={form.previewTitle}>לחצי על איור כדי להוסיף אותו וגררי אותו על המפה. לחיצה כפולה על השביל מוסיפה נקודת עיקול (גוררים אותה), ולחיצה כפולה על נקודה מוחקת אותה</p>
                <div className={styles.palette} role="group" aria-label="איורים להוספה">
                    {ART_KEYS.map(art => (
                        <button key={art} type="button" className={styles.paletteItem} onClick={() => addStation(art)}
                            disabled={draft.stations.length >= MAX_STATIONS} title={ART_LABELS[art]} aria-label={`הוספת ${ART_LABELS[art]}`}>
                            <MapArt name={art} />
                        </button>
                    ))}
                </div>

                <ParchmentSurface className={styles.sheet}>
                    <MapCanvas config={draft} canvasRef={canvasRef} onSegmentDoubleClick={addBend}>
                        {draft.stations.map((st, i) => (
                            <React.Fragment key={st.id}>
                                {st.label && (
                                    <MapPin x={st.x} y={st.y + st.size * 0.85} size={Math.max(st.size * 1.8, 16)} className={styles.labelPin}>
                                        <span className={styles.label}>{st.label}</span>
                                    </MapPin>
                                )}
                                <MapPin x={st.x} y={st.y} size={st.size} vars={{ '--station-rot': `${st.rotation || 0}deg` }}
                                    className={`${styles.pin} ${st.id === selectedId ? styles.pinSelected : ''}`}
                                    role="button" tabIndex={0}
                                    aria-label={`תחנה ${i + 1}: ${st.label || ART_LABELS[st.art]}. גררי או הזיזי בחיצים`}
                                    onPointerDown={(e) => onPinDown(e, st.id)}
                                    onPointerMove={(e) => onPinMove(e, st.id)}
                                    onPointerUp={onPinUp}
                                    onPointerCancel={onPinUp}
                                    onFocus={() => setSelectedId(st.id)}
                                    onKeyDown={(e) => onPinKey(e, st)}>
                                    <MapArt name={st.art} />
                                    <span className={styles.order} aria-hidden="true">{i + 1}</span>
                                    {st.mode === 'locked' && <span className={styles.badge} aria-hidden="true"><AntiqueLock state="locked" size="sm" /></span>}
                                    {st.mode === 'movable' && <span className={`${styles.badge} ${styles.badgeMove}`} aria-hidden="true">⇄</span>}
                                    {st.mode === 'audio' && <span className={`${styles.badge} ${styles.badgeMove}`} aria-hidden="true">♪</span>}
                                </MapPin>
                            </React.Fragment>
                        ))}
                        {draft.showPath && pathSegments(draft.stations).map(seg => (
                            seg.bends.length === 0 && seg.handle ? (
                                // קטע בלי נקודות: נקודה ריקה באמצע. גרירה יוצרת את נקודת העיקול הראשונה
                                <MapPin key={`handle-${seg.index}`} x={seg.handle.x} y={seg.handle.y} size={2.4}
                                    className={styles.handle}
                                    role="button" tabIndex={-1}
                                    aria-label={`עיקול השביל בין תחנה ${seg.index + 1} ל-${seg.index + 2}`}
                                    title="גררי כדי לעקל · לחיצה כפולה על הקו מוסיפה נקודה"
                                    onPointerDown={(e) => onHandleDown(e, seg.index, 0)}
                                    onPointerMove={(e) => onHandleMove(e, seg.index, 0)}
                                    onPointerUp={onHandleUp}
                                    onPointerCancel={onHandleUp} />
                            ) : seg.bends.map((p, k) => (
                                <MapPin key={`bend-${seg.index}-${k}`} x={p.x} y={p.y} size={2.6}
                                    className={`${styles.handle} ${styles.handleSet}`}
                                    role="button" tabIndex={-1}
                                    aria-label={`נקודת עיקול ${k + 1} בין תחנה ${seg.index + 1} ל-${seg.index + 2}`}
                                    title="גררי כדי לעקל · לחיצה כפולה מוחקת את הנקודה"
                                    onPointerDown={(e) => onHandleDown(e, seg.index, k)}
                                    onPointerMove={(e) => onHandleMove(e, seg.index, k)}
                                    onPointerUp={onHandleUp}
                                    onPointerCancel={onHandleUp}
                                    onDoubleClick={(e) => { e.stopPropagation(); removeBend(seg.index, k); }} />
                            ))
                        ))}
                    </MapCanvas>
                </ParchmentSurface>
                {draft.stations.length >= MAX_STATIONS && <p className={styles.note}>הגעת למקסימום של {MAX_STATIONS} איורים.</p>}
            </div>

            {/* === הגדרות === */}
            <div className={form.fields}>
                <fieldset className={form.group}>
                    <legend className={form.label}>רקע המפה</legend>
                    <Segmented
                        options={[{ id: 'plain', label: 'קלף חלק' }, { id: 'preset', label: 'מפה עתיקה' }, { id: 'asset', label: 'מפה משלי' }]}
                        value={draft.background.kind}
                        onChange={(kind) => setBackground(kind === 'preset' ? { kind, preset: normalizePreset(draft.background.preset) } : { kind })}
                    />
                    {draft.background.kind === 'preset' && (
                        <div className={styles.presets}>
                            {Object.entries(PRESET_LABELS).map(([id, text]) => (
                                <button key={id} type="button" aria-pressed={normalizePreset(draft.background.preset) === id}
                                    className={`${styles.presetCard} ${normalizePreset(draft.background.preset) === id ? styles.presetActive : ''}`}
                                    onClick={() => setBackground({ kind: 'preset', preset: id })}>
                                    <span className={styles.presetThumb}><img src={presetUrl(id)} alt="" loading="lazy" /></span>
                                    <span>{text}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    {draft.background.kind === 'asset' && (
                        <div className={styles.gallery}>
                            <button type="button" className={styles.uploadTile} onClick={() => fileRef.current?.click()} disabled={uploading}>
                                {uploading ? 'מעלה...' : '＋ העלאת מפה חדשה'}
                            </button>
                            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(',')} className={styles.hiddenInput}
                                onChange={(e) => handleUpload(e.target.files?.[0])} />
                            {images.map(img => (
                                <button key={img.id} type="button" aria-pressed={draft.background.asset_id === img.id} title={img.name}
                                    className={`${styles.thumb} ${draft.background.asset_id === img.id ? styles.thumbActive : ''}`}
                                    onClick={() => setBackground({ kind: 'asset', asset_id: img.id, url: img.file_url })}>
                                    <img src={assetUrl(img.file_url)} alt={img.name} loading="lazy" />
                                </button>
                            ))}
                        </div>
                    )}
                    {uploadError && <p className={form.error}>{uploadError}</p>}
                </fieldset>

                <label className={styles.check}>
                    <input type="checkbox" checked={draft.showPath} onChange={(e) => update({ showPath: e.target.checked })} />
                    שביל מקווקו בדיו שמחבר את התחנות לפי הסדר
                </label>

                {/* רשימת התחנות = סדר המסלול */}
                <fieldset className={form.group}>
                    <legend className={form.label}>המסלול ({draft.stations.length}/{MAX_STATIONS})</legend>
                    {draft.stations.length === 0 && <p className={styles.note}>עוד אין איורים. לחצי על איור מעל המפה.</p>}
                    <ol className={styles.list}>
                        {draft.stations.map((st, i) => (
                            <li key={st.id} className={`${styles.row} ${st.id === selectedId ? styles.rowSelected : ''}`}>
                                <button type="button" className={styles.rowMain} onClick={() => setSelectedId(st.id)}>
                                    <span className={styles.rowNum}>{i + 1}</span>
                                    <span className={styles.rowArt}><MapArt name={st.art} /></span>
                                    <span className={styles.rowText}>{st.label || ART_LABELS[st.art]}</span>
                                    <span className={styles.rowMode}>{MODE_LABELS[st.mode]}</span>
                                </button>
                                <button type="button" className={styles.iconBtn} onClick={() => moveInOrder(i, -1)} disabled={i === 0} aria-label="להקדים במסלול">▲</button>
                                <button type="button" className={styles.iconBtn} onClick={() => moveInOrder(i, 1)} disabled={i === draft.stations.length - 1} aria-label="לאחר במסלול">▼</button>
                                <button type="button" className={`${styles.iconBtn} ${styles.removeBtn}`} onClick={() => removeStation(st.id)} aria-label="הסרה מהמפה">✕</button>
                            </li>
                        ))}
                    </ol>
                </fieldset>

                {/* הגדרות התחנה הנבחרת */}
                {selected && (
                    <fieldset className={`${form.group} ${styles.stationBox}`}>
                        <legend className={form.label}>תחנה {selectedIndex + 1}: {ART_LABELS[selected.art]}</legend>

                        <label className={form.field}>
                            <span className={form.label}>תווית בכתב יד (אופציונלי)</span>
                            <input className={form.input} value={selected.label} maxLength={40}
                                onChange={(e) => updateStation(selected.id, { label: e.target.value })} placeholder="למשל: מערת הלחישות" />
                        </label>

                        <label className={form.field}>
                            <span className={form.label}>גודל על המפה</span>
                            <input type="range" min="6" max="30" step="1" value={selected.size}
                                onChange={(e) => updateStation(selected.id, { size: Number(e.target.value) })} />
                        </label>

                        <label className={form.field}>
                            <span className={form.label}>סיבוב: <bdi dir="ltr">{selected.rotation || 0}°</bdi></span>
                            <span className={styles.rotateRow}>
                                <input type="range" min="-180" max="180" step="1" value={selected.rotation || 0}
                                    aria-label="סיבוב האיור במעלות"
                                    onChange={(e) => updateStation(selected.id, { rotation: Number(e.target.value) })} />
                                <button type="button" className={styles.iconBtn} onClick={() => updateStation(selected.id, { rotation: 0 })}
                                    disabled={!selected.rotation} aria-label="איפוס הסיבוב">↺</button>
                            </span>
                        </label>

                        <span className={form.label}>התנהגות</span>
                        <Segmented options={selected.mode === 'audio' ? [...MODES, LEGACY_AUDIO_MODE] : MODES}
                            value={selected.mode} onChange={(mode) => updateStation(selected.id, { mode })} />

                        {selected.mode === 'movable' && (
                            <div className={styles.modeBox}>
                                <span className={form.label}>לאן החפץ זז</span>
                                <Segmented options={DIRECTIONS} value={selected.direction} onChange={(direction) => updateStation(selected.id, { direction })} />
                                <span className={form.label}>מה מסתתר מתחתיו</span>
                                <Segmented options={UNDER_TYPES} value={selected.under.type}
                                    onChange={(type) => updateStation(selected.id, { under: { ...selected.under, type } })} />
                                {selected.under.type === 'scroll' && (
                                    <input className={form.input} value={selected.under.title} maxLength={80} placeholder="כותרת המגילה (אופציונלי)"
                                        onChange={(e) => updateStation(selected.id, { under: { ...selected.under, title: e.target.value } })} />
                                )}
                                <textarea className={form.textarea} value={selected.under.text}
                                    placeholder={{ scroll: 'תוכן המגילה...', code: 'הקוד שחרוט בקלף, למשל 7-3-9', x: 'מילה קטנה ליד ה-X (אופציונלי)' }[selected.under.type]}
                                    onChange={(e) => updateStation(selected.id, { under: { ...selected.under, text: e.target.value } })} />
                            </div>
                        )}

                        {selected.mode === 'locked' && (
                            <div className={styles.modeBox}>
                                <span className={form.label}>סוג המנעול</span>
                                <Segmented options={Object.entries(VARIANT_LABELS).map(([id, label]) => ({ id, label }))}
                                    value={selected.lock.variant} onChange={(variant) => changeLock(selected, { variant })} />
                                <span className={form.label}>סמלים</span>
                                <Segmented options={Object.entries(SYMBOL_SET_LABELS).map(([id, label]) => ({ id, label }))}
                                    value={selected.lock.symbolSet} onChange={(symbolSet) => changeLock(selected, { symbolSet })} />
                                <span className={form.label}>אורך הקוד</span>
                                <Segmented narrow options={LENGTHS.map(n => ({ id: n, label: String(n) }))}
                                    value={selected.lock.length} onChange={(length) => changeLock(selected, { length })} />

                                <p className={form.previewTitle}>קבעי את הקוד בסיבוב המנעול</p>
                                <div className={styles.lockPreview}>
                                    <CodeLock
                                        key={`${selected.id}-${selected.lock.variant}-${selected.lock.symbolSet}-${selected.lock.length}`}
                                        variant={selected.lock.variant}
                                        symbolSet={selected.lock.symbolSet}
                                        length={selected.lock.length}
                                        value={selected.code}
                                        onChange={(code) => updateStation(selected.id, { code })}
                                        onTurn={playClick}
                                    />
                                </div>

                                <input className={form.input} value={selected.lock.hint} maxLength={120} placeholder="שורת רמז לשחקן (אופציונלי)"
                                    onChange={(e) => changeLock(selected, { hint: e.target.value })} />

                                <span className={form.label}>מה ייחשף בפתיחה</span>
                                <Segmented options={REVEAL_TYPES} value={selected.reveal.type}
                                    onChange={(type) => updateStation(selected.id, { reveal: { ...selected.reveal, type } })} />
                                <input className={form.input} value={selected.reveal.title} maxLength={80} placeholder="כותרת (אופציונלי)"
                                    onChange={(e) => updateStation(selected.id, { reveal: { ...selected.reveal, title: e.target.value } })} />
                                {selected.reveal.type === 'image' ? (
                                    <ImageGalleryPicker label="התמונה שתיחשף בפתיחה" value={selected.reveal.asset_id} sources={['popup']} uploadKind="popup"
                                        onChange={(asset) => updateStation(selected.id, { reveal: { ...selected.reveal, asset_id: asset.id } })} />
                                ) : (
                                    <textarea className={form.textarea} value={selected.reveal.text}
                                        placeholder={selected.reveal.type === 'scroll' ? 'המשך הסיפור...' : 'למשל: הקוד לדלת הוא 4-1-7'}
                                        onChange={(e) => updateStation(selected.id, { reveal: { ...selected.reveal, text: e.target.value } })} />
                                )}
                            </div>
                        )}
                        {selected.mode === 'audio' && (
                            <div className={styles.modeBox}>
                                <span className={form.label}>מה יתנגן בלחיצה</span>
                                <AudioPicker value={selected.audio} onChange={(audio) => updateStation(selected.id, { audio })} />
                            </div>
                        )}
                    </fieldset>
                )}
            </div>
        </div>
    );
};

export default MapEditor;
