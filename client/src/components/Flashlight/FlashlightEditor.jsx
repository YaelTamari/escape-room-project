import React, { useRef, useState } from 'react';
import FlashlightStage, { Clue, Prop } from './FlashlightStage';
import FlashlightPopup from './FlashlightPopup';
import MapArt from '../TreasureMap/MapArt';
import { ART_KEYS, ART_LABELS, PRESET_LABELS, presetUrl, normalizePreset } from '../TreasureMap/mapLabels';
import {
    MAX_CLUES, MIN_BEAM, MAX_BEAM, LIGHT_LABELS, newClue, MAX_PROPS, PROP_LABELS, newProp,
    PROP_ROLE_OPTIONS, SLIDE_LABELS, stampClueOf, hiddenClueOf, markOffsetFrom, INK_PRESETS,
    MIN_MARK_SCALE, MAX_MARK_SCALE, MAX_MARK_OFFSET, MIN_PROP_SIZE, MAX_PROP_SIZE
} from './flashlightDraft';
import { useCssVariables } from '../../hooks/useCssVariables';
import ImageGalleryPicker from '../ImageGalleryPicker/ImageGalleryPicker';
import { propImage } from '../Toolbox/toolIcons';
import audioEngine from '../../services/audioEngine';
import form from '../ElementEditor/ElementEditor.module.css';
import styles from './Flashlight.module.css';
import Icon from '../Icon/Icon';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const Segmented = ({ options, value, onChange }) => (
    <div className={form.segmented}>
        {options.map(o => (
            <button key={o.id} type="button" aria-pressed={value === o.id}
                className={`${form.segment} ${value === o.id ? form.segmentActive : ''}`}
                onClick={() => onChange(o.id)}>{o.icon && <Icon name={o.icon} size="xs" />} {o.label}</button>
        ))}
    </div>
);

/** עיגול צבע אחד בבחירת הדיו (הצבע עובר כמשתנה CSS, בלי inline style) */
const InkSwatch = ({ color, label, checked, onPick }) => {
    const ref = useCssVariables({ '--swatch': color });
    return (
        <button ref={ref} type="button" role="radio" aria-checked={checked} title={label} aria-label={label}
            className={styles.inkSwatch} onClick={() => onPick(color)} />
    );
};

/** צבע הדיו של טקסט חרוט: 5 צבעים מוכנים, ובחירה חופשית */
const InkPicker = ({ value, onChange }) => (
    <div className={styles.inkRow} role="radiogroup" aria-label="צבע הדיו">
        <span className={styles.inkLabel}>צבע הדיו:</span>
        {INK_PRESETS.map(p => (
            <InkSwatch key={p.color} color={p.color} label={p.label} checked={(value || '') === p.color} onPick={onChange} />
        ))}
        <input type="color" className={styles.inkCustom} value={value || '#3b2314'} aria-label="צבע אחר"
            title="צבע אחר" onChange={(e) => onChange(e.target.value)} />
        {value && <button type="button" className={styles.ghostButton} onClick={() => onChange('')}>ברירת מחדל</button>}
    </div>
);

/**
 * בחירת סמל מהמפה או טקסט קצר (להטבעה על חפץ, או למה שמסתתר מאחורי חפץ זז),
 * עם מיקום על החפץ, גודל, וצבע דיו לטקסט. אפשר גם לגרור ולשנות גודל ישירות על הבמה.
 */
const MarkPicker = ({ mark, onChange, textPlaceholder, ariaLabel }) => (
    <>
        <Segmented
            options={[{ id: 'icon', label: 'סמל מהמפה', icon: 'map' }, { id: 'text', label: 'קוד / טקסט', icon: 'InkAndQuill' }]}
            value={mark.kind}
            onChange={(kind) => onChange({ ...mark, kind })}
        />
        {mark.kind === 'text' ? (
            <>
                <input className={form.input} value={mark.text || ''} maxLength={60} placeholder={textPlaceholder}
                    onChange={(e) => onChange({ ...mark, text: e.target.value })} />
                <InkPicker value={mark.color} onChange={(color) => onChange({ ...mark, color })} />
            </>
        ) : (
            <div className={styles.iconPicker} role="radiogroup" aria-label={ariaLabel}>
                {ART_KEYS.map(art => (
                    <button key={art} type="button" role="radio" aria-checked={mark.art === art} title={ART_LABELS[art]}
                        className={`${styles.iconChoice} ${mark.art === art ? styles.iconChoiceActive : ''}`}
                        onClick={() => onChange({ ...mark, art })}>
                        <MapArt name={art} />
                    </button>
                ))}
            </div>
        )}
        <label className={styles.clueSize}>
            ימינה / שמאלה
            <input type="range" min={-MAX_MARK_OFFSET} max={MAX_MARK_OFFSET} step="1" value={mark.dx || 0}
                onChange={(e) => onChange({ ...mark, dx: Number(e.target.value) })} />
        </label>
        <label className={styles.clueSize}>
            למעלה / למטה
            <input type="range" min={-MAX_MARK_OFFSET} max={MAX_MARK_OFFSET} step="1" value={mark.dy || 0}
                onChange={(e) => onChange({ ...mark, dy: Number(e.target.value) })} />
        </label>
        <label className={styles.clueSize}>
            גודל ({Math.round(mark.scale)}%)
            <input type="range" min={MIN_MARK_SCALE} max={MAX_MARK_SCALE} step="1" value={mark.scale}
                onChange={(e) => onChange({ ...mark, scale: Number(e.target.value) })} />
        </label>
    </>
);

/** מסגרת בחירה עם 4 ידיות פינה. גרירת ידית משנה את הגודל ביחס למרחק מהמרכז */
const SelectFrame = ({ onHandleDown, onHandleMove, onHandleUp }) => (
    <span className={styles.selectFrame} aria-hidden="true">
        {['nw', 'ne', 'sw', 'se'].map(corner => (
            <span key={corner} className={`${styles.handle} ${styles[`handle_${corner}`]}`}
                onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp} />
        ))}
    </span>
);

/**
 * עורך הפנס (12ז): משטח (תמונה / מפת אוצר / מגילה), סוג אור וגודל אלומה, רמזים נסתרים,
 * וחפצים בשלוש שכבות: תפאורה, הטבעת אלמנט על חפץ, וחפץ זז שמסתיר פריט או רמז.
 * הכל נגרר למקום על תצוגה מקדימה. "לנסות את הפנס" פותח את החלון של השחקן עם הטיוטה.
 * value: הטיוטה (initialFlashlightDraft) · onChange(draft) · title: לתצוגה המקדימה
 */
const FlashlightEditor = ({ value: draft, onChange, title }) => {
    const [selectedId, setSelectedId] = useState(draft.clues[0]?.id || '');
    const [selectedPropId, setSelectedPropId] = useState('');
    const [preview, setPreview] = useState(false);
    const stageRef = useRef(null);
    const dragRef = useRef(null);            // { kind: 'clue' | 'prop', id } בזמן גרירה
    const props = draft.props || [];

    const update = (patch) => onChange({ ...draft, ...patch });
    const updateProp = (id, patch) => update({ props: props.map(p => (p.id === id ? { ...p, ...patch } : p)) });
    const addProp = (key) => {
        if (props.length >= MAX_PROPS) return;
        const prop = newProp(key, props.length);
        update({ props: [...props, prop] });
        setSelectedPropId(prop.id);
    };
    const removeProp = (id) => {
        update({ props: props.filter(p => p.id !== id) });
        if (id === selectedPropId) setSelectedPropId('');
    };
    const setSurface = (surface) => update({ surface });
    const updateClue = (id, patch) => update({ clues: draft.clues.map(c => (c.id === id ? { ...c, ...patch } : c)) });

    const addClue = (kind) => {
        if (draft.clues.length >= MAX_CLUES) return;
        const clue = newClue(kind, draft.clues.length);
        update({ clues: [...draft.clues, clue] });
        setSelectedId(clue.id);
    };
    const removeClue = (id) => {
        const clues = draft.clues.filter(c => c.id !== id);
        update({ clues });
        if (id === selectedId) setSelectedId(clues[0]?.id || '');
    };

    // --- בחירה, גרירה ושינוי גודל על הבמה ---
    // active: הפריט שמסומן במסגרת עם ידיות: { kind: 'clue' | 'prop' | 'stamp' | 'hidden', id }
    // (ל-stamp ול-hidden ה-id הוא של החפץ שהם שייכים אליו)
    const [active, setActive] = useState(null);
    const resizeRef = useRef(null);
    const select = (kind, id) => {
        setActive({ kind, id });
        if (kind === 'clue') setSelectedId(id); else setSelectedPropId(id);
    };
    const isActive = (kind, id) => active?.kind === kind && active.id === id;

    const toPercent = (e) => {
        const rect = stageRef.current.getBoundingClientRect();
        return {
            x: Math.round(clamp(((e.clientX - rect.left) / rect.width) * 1000, 0, 1000)) / 10,
            y: Math.round(clamp(((e.clientY - rect.top) / rect.height) * 1000, 0, 1000)) / 10
        };
    };
    const propById = (id) => props.find(p => p.id === id);
    const markKey = (kind) => (kind === 'stamp' ? 'stamp' : 'hidden');

    // הזזה של פריט למיקום על הבמה (x, y באחוזים). הטבעה / פריט מוסתר נשמרים כהיסט מהחפץ
    const moveItem = (kind, id, pos) => {
        if (kind === 'clue') return updateClue(id, pos);
        if (kind === 'prop') return updateProp(id, pos);
        const prop = propById(id);
        if (prop) updateProp(id, { [markKey(kind)]: { ...prop[markKey(kind)], ...markOffsetFrom(prop, pos.x, pos.y) } });
        return undefined;
    };
    const currentPosition = (kind, id) => {
        if (kind === 'clue') return draft.clues.find(c => c.id === id);
        const prop = propById(id);
        if (!prop) return null;
        if (kind === 'prop') return prop;
        return kind === 'stamp' ? stampClueOf(prop) : hiddenClueOf(prop);
    };

    const onItemDown = (e, kind, id) => {
        e.preventDefault();
        e.stopPropagation();
        select(kind, id);
        dragRef.current = { kind, id };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onItemMove = (e, kind, id) => {
        const drag = dragRef.current;
        if (!drag || drag.kind !== kind || drag.id !== id) return;
        moveItem(kind, id, toPercent(e));
    };
    const onItemUp = () => { dragRef.current = null; };
    const onItemKey = (e, kind, id) => {
        const step = e.shiftKey ? 5 : 1;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (!moves[e.key]) return;
        e.preventDefault();
        const pos = currentPosition(kind, id);
        if (pos) moveItem(kind, id, { x: clamp(pos.x + moves[e.key][0], 0, 100), y: clamp(pos.y + moves[e.key][1], 0, 100) });
    };
    const dragHandlers = (kind, id) => ({
        role: 'button',
        tabIndex: 0,
        onPointerDown: (e) => onItemDown(e, kind, id),
        onPointerMove: (e) => onItemMove(e, kind, id),
        onPointerUp: onItemUp,
        onPointerCancel: onItemUp,
        onFocus: () => select(kind, id),
        onKeyDown: (e) => onItemKey(e, kind, id)
    });

    // שינוי גודל בידית: הערך החדש = הערך בהתחלה × (המרחק הנוכחי מהמרכז / המרחק בהתחלה)
    const sizeOf = (kind, id) => {
        if (kind === 'clue') return draft.clues.find(c => c.id === id)?.size;
        const prop = propById(id);
        if (!prop) return null;
        return kind === 'prop' ? prop.size : prop[markKey(kind)].scale;
    };
    const setSize = (kind, id, value) => {
        if (kind === 'clue') return updateClue(id, { size: Math.round(clamp(value, 3, 25)) });
        if (kind === 'prop') return updateProp(id, { size: Math.round(clamp(value, MIN_PROP_SIZE, MAX_PROP_SIZE)) });
        const prop = propById(id);
        return updateProp(id, { [markKey(kind)]: { ...prop[markKey(kind)], scale: Math.round(clamp(value, MIN_MARK_SCALE, MAX_MARK_SCALE)) } });
    };
    const handleProps = (kind, id) => ({
        onHandleDown: (e) => {
            e.preventDefault();
            e.stopPropagation();
            const pin = e.currentTarget.closest('[data-pin]');
            const rect = pin.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            resizeRef.current = { kind, id, cx, cy, start: sizeOf(kind, id), dist: Math.max(4, Math.hypot(e.clientX - cx, e.clientY - cy)) };
            e.currentTarget.setPointerCapture(e.pointerId);
        },
        onHandleMove: (e) => {
            const r = resizeRef.current;
            if (!r) return;
            e.stopPropagation();
            setSize(r.kind, r.id, r.start * (Math.hypot(e.clientX - r.cx, e.clientY - r.cy) / r.dist));
        },
        onHandleUp: (e) => { e.stopPropagation(); resizeRef.current = null; }
    });
    const frameFor = (kind, id) => (isActive(kind, id) ? <SelectFrame {...handleProps(kind, id)} /> : null);

    const hasSomethingToFind = draft.clues.length > 0 || props.some(p => p.role !== 'decor');

    const openPreview = () => { audioEngine.unlock(); setPreview(true); };

    return (
        <div className={styles.editorLayout}>
            {/* === תצוגה: המשטח עם הרמזים (גלויים, על רקע מוחשך) === */}
            <div className={styles.editorBoard}>
                <p className={form.previewTitle}>לחצי על חפץ, הטבעה או טקסט כדי לבחור: גררי להזזה, ומשכי פינה לשינוי גודל. אצל השחקן הכל חשוך, והם נראים רק באור הפנס</p>
                <FlashlightStage surface={draft.surface} stageRef={stageRef} className={styles.editStage}
                    onPointerDown={(e) => { if (!e.target.closest('[data-pin]')) setActive(null); }}>
                    <div className={styles.editShade} aria-hidden="true" />
                    {props.map(p => (
                        <React.Fragment key={p.id}>
                            <Prop prop={p} data-pin="" className={p.id === selectedPropId ? styles.propSelected : ''}
                                aria-label={`${PROP_LABELS[p.prop]} (${PROP_ROLE_OPTIONS.find(o => o.id === p.role)?.label}). גררי, הזיזי בחיצים, או שני גודל בפינות`}
                                {...dragHandlers('prop', p.id)}>
                                {frameFor('prop', p.id)}
                            </Prop>
                            {/* בעורך רואים מראש את ההטבעה על החפץ, ואת מה שמסתתר מאחורי חפץ זז. גם אותם אפשר לגרור ולהגדיל */}
                            {p.role === 'stamp' && (p.stamp.kind === 'icon' || p.stamp.text) && (
                                <Clue clue={stampClueOf(p)} light={draft.light} className={styles.stampMark} data-pin=""
                                    aria-label={`ההטבעה על ה${PROP_LABELS[p.prop]}. גררי או שני גודל בפינות`}
                                    {...dragHandlers('stamp', p.id)}>
                                    {frameFor('stamp', p.id)}
                                </Clue>
                            )}
                            {p.role === 'movable' && (p.hidden.kind === 'icon' || p.hidden.text) && (
                                <Clue clue={hiddenClueOf(p)} light={draft.light} className={styles.editHidden} data-pin=""
                                    aria-label={`מה שמסתתר מאחורי ה${PROP_LABELS[p.prop]}. גררי או שני גודל בפינות`}
                                    {...dragHandlers('hidden', p.id)}>
                                    {frameFor('hidden', p.id)}
                                </Clue>
                            )}
                        </React.Fragment>
                    ))}
                    {draft.clues.map((c, i) => (
                        <Clue key={c.id} clue={c} light={draft.light} data-pin=""
                            className={c.id === selectedId ? styles.clueSelected : ''}
                            aria-label={`רמז ${i + 1}: ${c.kind === 'text' ? c.text || 'טקסט' : ART_LABELS[c.art]}. גררי או הזיזי בחיצים`}
                            {...dragHandlers('clue', c.id)}>
                            {frameFor('clue', c.id)}
                        </Clue>
                    ))}
                </FlashlightStage>
                <div className={styles.addRow}>
                    <button type="button" className={styles.ghostButton} onClick={openPreview} disabled={!hasSomethingToFind}>
                        <Icon name="lantern1" /> לנסות את הפנס
                    </button>
                </div>
            </div>

            {/* === הגדרות === */}
            <div className={form.fields}>
                <fieldset className={form.group}>
                    <legend className={form.label}>על מה מאירים</legend>
                    <Segmented
                        options={[{ id: 'asset', label: 'תמונה', icon: 'painting' }, { id: 'preset', label: 'מפת אוצר', icon: 'map' }, { id: 'scroll', label: 'מגילה', icon: 'scroll' }]}
                        value={draft.surface.kind}
                        onChange={(kind) => setSurface(kind === 'preset' ? { kind, preset: normalizePreset(draft.surface.preset) } : { kind })}
                    />
                    {draft.surface.kind === 'preset' && (
                        <div className={styles.surfaceOptions}>
                            {Object.entries(PRESET_LABELS).map(([id, text]) => (
                                <button key={id} type="button" aria-pressed={normalizePreset(draft.surface.preset) === id}
                                    className={`${styles.surfaceCard} ${normalizePreset(draft.surface.preset) === id ? styles.surfaceActive : ''}`}
                                    onClick={() => setSurface({ kind: 'preset', preset: id })}>
                                    <img src={presetUrl(id)} alt="" loading="lazy" />
                                    <span>{text}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    {/* רקע החדר: גלריה ויזואלית (רקעי חדרים ומפות) עם העלאה בגרירה */}
                    {draft.surface.kind === 'asset' && (
                        <ImageGalleryPicker
                            label="תמונת הרקע של הפנס (תמונות חלון בלבד)"
                            value={draft.surface.asset_id}
                            sources={['popup']}
                            uploadKind="popup"
                            onChange={(asset) => setSurface({ kind: 'asset', asset_id: asset.id, url: asset.file_url })}
                        />
                    )}
                </fieldset>

                <fieldset className={form.group}>
                    <legend className={form.label}>סוג האור</legend>
                    <Segmented options={Object.entries(LIGHT_LABELS).map(([id, label]) => ({ id, label }))}
                        value={draft.light} onChange={(light) => update({ light })} />
                    <label className={form.field}>
                        <span className={form.label}>גודל האלומה: {draft.beam}%</span>
                        <input type="range" min={MIN_BEAM} max={MAX_BEAM} step="1" value={draft.beam}
                            onChange={(e) => update({ beam: Number(e.target.value) })} />
                    </label>
                    <p className={styles.note}>אלומה קטנה = חיפוש קשה יותר.</p>
                </fieldset>

                <fieldset className={form.group}>
                    <legend className={form.label}>רמזים נסתרים ({draft.clues.length}/{MAX_CLUES})</legend>
                    {draft.clues.length === 0 && <p className={styles.note}>עוד אין רמזים. הוסיפי טקסט זוהר או סמל.</p>}
                    <ol className={styles.clueList}>
                        {draft.clues.map((c, i) => (
                            <li key={c.id} className={`${styles.clueRow} ${c.id === selectedId ? styles.clueRowSelected : ''}`}>
                                <button type="button" className={styles.clueNum} onClick={() => setSelectedId(c.id)} aria-label={`בחירת רמז ${i + 1}`}>{i + 1}</button>
                                <div className={styles.clueFields}>
                                    {c.kind === 'text' ? (
                                        <input className={form.input} value={c.text} maxLength={60} placeholder="למשל: 7-3-9 או 'מתחת לעוגן'"
                                            onFocus={() => setSelectedId(c.id)}
                                            onChange={(e) => updateClue(c.id, { text: e.target.value })} />
                                    ) : (
                                        c.id === selectedId ? (
                                            <div className={styles.iconPicker} role="radiogroup" aria-label="הסמל של הרמז">
                                                {ART_KEYS.map(art => (
                                                    <button key={art} type="button" role="radio" aria-checked={c.art === art} title={ART_LABELS[art]}
                                                        className={`${styles.iconChoice} ${c.art === art ? styles.iconChoiceActive : ''}`}
                                                        onClick={() => updateClue(c.id, { art })}>
                                                        <MapArt name={art} />
                                                    </button>
                                                ))}
                                            </div>
                                        ) : <span className={styles.note}>סמל: {ART_LABELS[c.art]}</span>
                                    )}
                                    <label className={styles.clueSize}>
                                        גודל החפץ
                                        <input type="range" min="3" max="25" step="1" value={c.size}
                                            onChange={(e) => updateClue(c.id, { size: Number(e.target.value) })} />
                                    </label>
                                    <label className={styles.clueSize}>
                                        סיבוב
                                        <input type="range" min="-180" max="180" step="1" value={c.rotation || 0}
                                            onChange={(e) => updateClue(c.id, { rotation: Number(e.target.value) })} />
                                    </label>
                                </div>
                                <button type="button" className={styles.removeButton} onClick={() => removeClue(c.id)} aria-label={`מחיקת רמז ${i + 1}`}>✕</button>
                            </li>
                        ))}
                    </ol>
                    <div className={styles.addRow}>
                        <button type="button" className={styles.ghostButton} onClick={() => addClue('text')} disabled={draft.clues.length >= MAX_CLUES}>＋ טקסט זוהר</button>
                        <button type="button" className={styles.ghostButton} onClick={() => addClue('icon')} disabled={draft.clues.length >= MAX_CLUES}>＋ סמל מהמפה</button>
                    </div>
                </fieldset>

                {/* חפצים בשלוש שכבות: תפאורה · הטבעת אלמנט על חפץ · חפץ זז שמסתיר פריט/רמז */}
                <fieldset className={form.group}>
                    <legend className={form.label}>חפצים בחדר ({props.length}/{MAX_PROPS})</legend>
                    <div className={styles.propPalette} role="group" aria-label="חפצים להוספה">
                        {Object.entries(PROP_LABELS).map(([key, label]) => (
                            <button key={key} type="button" className={styles.propChoice} onClick={() => addProp(key)}
                                disabled={props.length >= MAX_PROPS} aria-label={`הוספת ${label}`}>
                                <img src={propImage(key)} alt="" />
                                <span>{label}</span>
                            </button>
                        ))}
                    </div>
                    <ol className={styles.clueList}>
                        {props.map(p => (
                            <li key={p.id} className={`${styles.clueRow} ${p.id === selectedPropId ? styles.clueRowSelected : ''}`}>
                                <button type="button" className={`${styles.clueNum} ${styles.propNum}`} onClick={() => setSelectedPropId(p.id)} aria-label={`בחירת ${PROP_LABELS[p.prop]}`}>
                                    <img src={propImage(p.prop)} alt="" className={styles.propThumb} />
                                </button>
                                <div className={styles.clueFields}>
                                    <div className={styles.roleChoices}>
                                        <Segmented
                                            options={PROP_ROLE_OPTIONS}
                                            value={p.role}
                                            onChange={(role) => { updateProp(p.id, { role }); setSelectedPropId(p.id); }}
                                        />
                                    </div>
                                    {p.role === 'stamp' && (
                                        <>
                                            <span className={styles.note}>מה מוטבע על פני ה{PROP_LABELS[p.prop]}? (למשל חותם שעווה על תיבה)</span>
                                            <MarkPicker mark={p.stamp} ariaLabel="הסמל שמוטבע על החפץ" textPlaceholder="חריטה, למשל: 3-8-1"
                                                onChange={(stamp) => { updateProp(p.id, { stamp }); setSelectedPropId(p.id); }} />
                                        </>
                                    )}
                                    {p.role === 'movable' && (
                                        <>
                                            <span className={styles.note}>מה מסתתר מאחורי ה{PROP_LABELS[p.prop]}?</span>
                                            <MarkPicker mark={p.hidden} ariaLabel="הפריט שמסתתר מאחורי החפץ" textPlaceholder="קוד חרוט או רמז, למשל: 4-1-7"
                                                onChange={(hidden) => { updateProp(p.id, { hidden }); setSelectedPropId(p.id); }} />
                                            <span className={styles.note}>לאן החפץ זז כשלוחצים עליו?</span>
                                            <Segmented
                                                options={Object.entries(SLIDE_LABELS).map(([id, label]) => ({ id, label }))}
                                                value={p.slide}
                                                onChange={(slide) => updateProp(p.id, { slide })}
                                            />
                                        </>
                                    )}
                                    <label className={styles.clueSize}>
                                        גודל החפץ
                                        <input type="range" min={MIN_PROP_SIZE} max={MAX_PROP_SIZE} step="1" value={p.size}
                                            onChange={(e) => updateProp(p.id, { size: Number(e.target.value) })} />
                                    </label>
                                </div>
                                <button type="button" className={styles.removeButton} onClick={() => removeProp(p.id)} aria-label={`מחיקת ${PROP_LABELS[p.prop]}`}>✕</button>
                            </li>
                        ))}
                    </ol>
                    <p className={styles.note}>
                        שום דבר לא זוהר מראש: הטבעה נחשפת כשהאלומה עוברת עליה, וחפץ זז נדלק בזהב באור, ובלחיצה מחליק הצידה וחושף את מה שמתחתיו.
                    </p>
                </fieldset>
            </div>

            {preview && (
                <FlashlightPopup
                    config={{ ...draft }}
                    title={title || 'תצוגה מקדימה'}
                    playSfx={(name) => audioEngine.playSfx(name)}
                    onClose={() => setPreview(false)}
                />
            )}
        </div>
    );
};

export default FlashlightEditor;
