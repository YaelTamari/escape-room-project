import React, { useEffect, useRef, useState } from 'react';
import CodeLock from '../CodeLock/CodeLock';
import LockGlyph from '../CodeLock/LockGlyph';
import MapEditor from '../MapEditor/MapEditor';
import AudioPicker from '../AudioPicker/AudioPicker';
import FlashlightEditor from '../Flashlight/FlashlightEditor';
import { initialFlashlightDraft, validateFlashlightDraft, flashlightPayload } from '../Flashlight/flashlightDraft';
import { initialMapDraft, validateMapDraft, mapDraftPayload } from '../MapEditor/mapDraft';
import { createRoomElement, updateRoomElement } from '../../api/roomElementApi';
import ImageGalleryPicker from '../ImageGalleryPicker/ImageGalleryPicker';
import { SYMBOL_SET_LABELS, VARIANT_LABELS, initialCode, codeDirection } from '../../utils/lockSymbols';
import audioEngine from '../../services/audioEngine';
import styles from './ElementEditor.module.css';
import Icon from '../Icon/Icon';

const TYPES = [
    { id: 'scroll', icon: 'scroll', title: 'מגילה', text: 'טקסט על קלף עתיק' },
    { id: 'image', icon: 'painting', title: 'תמונה', text: 'תמונה מהמאגר או העלאה' },
    { id: 'lock', icon: 'lock', title: 'מנעול קודן', text: 'גלילים או חוגת מצפן, עם תוכן נסתר' },
    { id: 'map', icon: 'map', title: 'מפה אינטראקטיבית', text: 'מסלול תחנות: חפצים זזים ונעולים' },
    { id: 'audio', icon: 'mic', title: 'תיבת נגינה', text: 'הקלטה או קובץ שמע, עם גלי קול זהובים' },
    { id: 'flashlight', icon: 'lantern1', title: 'פנס', text: 'פנס חם או אור UV שחושף רמזים נסתרים בחושך' }
];

const REVEAL_TYPES = [
    { id: 'scroll', label: 'מגילת המשך סיפור', icon: 'scroll' },
    { id: 'text', label: 'טקסט קצר (למשל קוד)', icon: 'book' },
    { id: 'image', label: 'תמונה', icon: 'painting' }
];

const LENGTHS = [3, 4, 5, 6];

const parseJson = (value) => {
    if (!value) return null;
    if (typeof value === 'object') return value;
    try { return JSON.parse(value); } catch { return null; }
};

// ערכי הטופס ההתחלתיים: ריקים לאלמנט חדש, או מתוך אלמנט קיים בעריכה
const initialValues = (element) => {
    const config = parseJson(element?.config) || {};
    const secret = parseJson(element?.secret_content) || {};
    const reveal = secret.reveal || {};
    const symbolSet = config.symbolSet || 'digits';
    const length = config.length || 4;
    return {
        type: element?.element_type || 'scroll',
        label: element?.button_label || '',
        scrollText: element?.element_type === 'scroll' ? element.element_text || '' : '',
        assetId: element?.element_type === 'image' && element.asset_id ? String(element.asset_id) : '',
        stageId: element?.question_id ? String(element.question_id) : '',
        variant: config.variant || 'cylinder',
        symbolSet,
        length,
        code: Array.isArray(secret.code) ? secret.code : initialCode(symbolSet, length),
        revealType: reveal.type || 'scroll',
        revealTitle: reveal.title || '',
        revealText: reveal.text || '',
        revealAssetId: reveal.asset_id ? String(reveal.asset_id) : ''
    };
};

/**
 * עורך אלמנט לחדר (חלון רחב), ליצירה ולעריכה. לכל סוג טופס משלו, ולמנעול יש תצוגה מקדימה חיה:
 * המפתחת קובעת את הקוד בסיבוב הגלגלות / החוגה, בדיוק כמו שהשחקן יעשה.
 * element: אלמנט קיים לעריכה (אם לא נשלח: אלמנט חדש)
 * stages: שלבי החדר [{ id, label }], לבחירה "בכל השלבים" או "רק בשלב מסוים"
 * onSaved(isEdit): נקרא אחרי שמירה מוצלחת · onClose()
 */
const ElementEditor = ({ roomId, element = null, stages = [], onSaved, onClose }) => {
    const isEdit = !!element;
    const [initial] = useState(() => initialValues(element));
    const [type, setType] = useState(initial.type);
    const [label, setLabel] = useState(initial.label);
    const [scrollText, setScrollText] = useState(initial.scrollText);
    const [assetId, setAssetId] = useState(initial.assetId);
    const [stageId, setStageId] = useState(initial.stageId);    // '' = בכל השלבים

    // מנעול
    const [variant, setVariant] = useState(initial.variant);
    const [symbolSet, setSymbolSet] = useState(initial.symbolSet);
    const [length, setLength] = useState(initial.length);
    const [code, setCode] = useState(initial.code);
    const [revealType, setRevealType] = useState(initial.revealType);
    const [revealTitle, setRevealTitle] = useState(initial.revealTitle);
    const [revealText, setRevealText] = useState(initial.revealText);
    const [revealAssetId, setRevealAssetId] = useState(initial.revealAssetId);

    // מפה אינטראקטיבית (12ג+12ד): כל המפה היא טיוטה אחת שהעורך שלה מנהל
    const [mapDraft, setMapDraft] = useState(() => initialMapDraft(element?.element_type === 'map' ? element : null));
    // פנס (12ז): משטח, תאורה ורמזים נסתרים
    const [flashDraft, setFlashDraft] = useState(() => initialFlashlightDraft(element?.element_type === 'flashlight' ? element : null));

    // תיבת נגינה (12ה): הקובץ שנבחר / הוקלט, ושם אופציונלי לנגן
    const [audio, setAudio] = useState(() => {
        if (element?.element_type !== 'audio') return { asset_id: '', url: '', name: '' };
        const cfg = typeof element.config === 'string' ? JSON.parse(element.config) : element.config || {};
        return { asset_id: cfg.asset_id || '', url: cfg.url || '', name: cfg.title || '' };
    });
    // מנגינת רקע להקלטה (ליטושי 12ג-12ה): null = ללא
    const [bed, setBed] = useState(() => {
        if (element?.element_type !== 'audio') return null;
        const cfg = typeof element.config === 'string' ? JSON.parse(element.config) : element.config || {};
        return cfg.bed_asset_id ? { asset_id: cfg.bed_asset_id, url: cfg.bed_url || '', name: '' } : null;
    });

    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const firstFieldRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        firstFieldRef.current?.focus({ preventScroll: true });
        const handleKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    // שינוי סוג / סט / אורך מאפס את הקוד: קוד ישן כבר לא בהכרח חוקי
    const resetCode = (nextVariant, nextSet, nextLength) => {
        setCode(nextVariant === 'compass' ? [] : initialCode(nextSet, nextLength));
    };

    const changeVariant = (v) => { setVariant(v); resetCode(v, symbolSet, length); };
    const changeSet = (set) => { setSymbolSet(set); resetCode(variant, set, length); };
    const changeLength = (n) => { setLength(n); resetCode(variant, symbolSet, n); };

    const playClick = () => {
        audioEngine.unlock();
        audioEngine.playSfx('lockClick');
    };

    const buildPayload = () => {
        const base = { element_type: type, button_label: label.trim(), question_id: stageId ? Number(stageId) : null };
        if (type === 'scroll') return { ...base, element_text: scrollText };
        if (type === 'image') return { ...base, asset_id: Number(assetId) || null };
        if (type === 'map') return { ...base, map: mapDraftPayload(mapDraft) };
        if (type === 'flashlight') return { ...base, flashlight: flashlightPayload(flashDraft, label.trim()) };
        if (type === 'audio') return { ...base, audio: { asset_id: Number(audio.asset_id) || null, title: label.trim(), bed_asset_id: bed?.asset_id || null } };
        return {
            ...base,
            config: { variant, symbolSet, length },
            secret: {
                code,
                reveal: {
                    type: revealType,
                    title: revealTitle,
                    text: revealText,
                    asset_id: revealType === 'image' ? Number(revealAssetId) || null : null
                }
            }
        };
    };

    // בדיקה בדפדפן לפני השליחה (השרת בודק שוב בכל מקרה)
    const validate = () => {
        if (!label.trim()) return 'יש לכתוב את שם הכפתור שהשחקן יראה';
        if (type === 'scroll' && !scrollText.trim()) return 'יש לכתוב את תוכן המגילה';
        if (type === 'image' && !assetId) return 'יש לבחור תמונה מהמאגר';
        if (type === 'map') return validateMapDraft(mapDraft);
        if (type === 'flashlight') return validateFlashlightDraft(flashDraft);
        if (type === 'audio' && !audio.asset_id) return 'יש להקליט, להעלות או לבחור קובץ שמע';
        if (type === 'lock') {
            if (code.length !== length) return `יש לקבוע את כל ${length} הסמלים של הקוד בחוגה`;
            if (revealType !== 'image' && !revealText.trim()) return 'יש לכתוב את התוכן שייחשף בפתיחה';
            if (revealType === 'image' && !revealAssetId) return 'יש לבחור תמונה שתיחשף';
        }
        return '';
    };

    const handleSave = async (e) => {
        e.preventDefault();
        const problem = validate();
        if (problem) { setError(problem); return; }
        setSaving(true);
        setError('');
        try {
            if (isEdit) await updateRoomElement(element.id, buildPayload());
            else await createRoomElement(roomId, buildPayload());
            onSaved(isEdit);
        } catch (err) {
            setError(err?.error || err?.message || 'השמירה נכשלה. נסו שוב.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <form role="dialog" aria-modal="true" aria-labelledby="element-editor-title" className={`${styles.dialog} ${type === 'map' || type === 'flashlight' ? styles.dialogWide : ''}`} onSubmit={handleSave}>
                <button type="button" className={styles.close} onClick={onClose} aria-label="סגירה">×</button>
                <div className={styles.inner}>
                    <h2 id="element-editor-title" className={styles.title}>
                        {isEdit ? `עריכת "${initial.label}"` : 'אלמנט חדש לחדר'}
                    </h2>

                    {/* בחירת סוג */}
                    <div className={styles.typePicker} role="radiogroup" aria-label="סוג האלמנט">
                        {TYPES.map(t => (
                            <button
                                key={t.id}
                                type="button"
                                role="radio"
                                aria-checked={type === t.id}
                                className={`${styles.typeCard} ${type === t.id ? styles.typeActive : ''}`}
                                onClick={() => { setType(t.id); setError(''); }}
                            >
                                <span className={styles.typeIcon}>
                                    <Icon name={t.icon} size="lg" />
                                </span>
                                <span className={styles.typeTitle}>{t.title}</span>
                                <span className={styles.typeText}>{t.text}</span>
                            </button>
                        ))}
                    </div>

                    <div className={type === 'lock' ? styles.lockLayout : ''}>
                        <div className={styles.fields}>
                            <label className={styles.field}>
                                <span className={styles.label}>שם הכפתור לשחקן</span>
                                <input ref={firstFieldRef} className={styles.input} value={label} maxLength={50}
                                    onChange={e => setLabel(e.target.value)} placeholder="למשל: תיבת הכסף, הכספת שבקיר" />
                            </label>

                            {/* באיזה שלב האלמנט מופיע לשחקן */}
                            <fieldset className={styles.group}>
                                <legend className={styles.label}>מתי האלמנט מופיע בחדר</legend>
                                <div className={styles.segmented}>
                                    <button type="button" aria-pressed={!stageId}
                                        className={`${styles.segment} ${!stageId ? styles.segmentActive : ''}`}
                                        onClick={() => setStageId('')}>✦ בכל השלבים</button>
                                    <button type="button" aria-pressed={!!stageId} disabled={stages.length === 0}
                                        className={`${styles.segment} ${stageId ? styles.segmentActive : ''}`}
                                        onClick={() => setStageId(stageId || String(stages[0]?.id || ''))}>רק בשלב מסוים</button>
                                </div>
                                {stageId && (
                                    <select className={`${styles.input} ${styles.stageSelect}`} value={stageId}
                                        onChange={e => setStageId(e.target.value)} aria-label="השלב שבו האלמנט מופיע">
                                        {stages.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                                    </select>
                                )}
                                {stages.length === 0 && <span className={styles.hint}>עוד אין שלבים בחדר, ולכן האלמנט יופיע בכל השלבים.</span>}
                            </fieldset>

                            {type === 'scroll' && (
                                <label className={styles.field}>
                                    <span className={styles.label}>תוכן המגילה</span>
                                    <textarea className={styles.textarea} value={scrollText} onChange={e => setScrollText(e.target.value)}
                                        placeholder="הסיפור או הרמז שיופיעו על הקלף..." />
                                </label>
                            )}

                            {type === 'image' && (
                                <div className={styles.field}>
                                    <span className={styles.label}>התמונה שתיפתח לשחקן</span>
                                    <ImageGalleryPicker label="תמונה לאלמנט" value={assetId} sources={['popup']} uploadKind="popup"
                                        onChange={(asset) => setAssetId(String(asset.id))} />
                                </div>
                            )}

                            {type === 'lock' && (
                                <>
                                    <fieldset className={styles.group}>
                                        <legend className={styles.label}>סוג המנעול</legend>
                                        <div className={styles.segmented}>
                                            {Object.entries(VARIANT_LABELS).map(([id, text]) => (
                                                <button key={id} type="button" aria-pressed={variant === id}
                                                    className={`${styles.segment} ${variant === id ? styles.segmentActive : ''}`}
                                                    onClick={() => changeVariant(id)}>{text}</button>
                                            ))}
                                        </div>
                                    </fieldset>

                                    <fieldset className={styles.group}>
                                        <legend className={styles.label}>סמלים</legend>
                                        <div className={styles.segmented}>
                                            {Object.entries(SYMBOL_SET_LABELS).map(([id, text]) => (
                                                <button key={id} type="button" aria-pressed={symbolSet === id}
                                                    className={`${styles.segment} ${symbolSet === id ? styles.segmentActive : ''}`}
                                                    onClick={() => changeSet(id)}>{text}</button>
                                            ))}
                                        </div>
                                    </fieldset>

                                    <fieldset className={styles.group}>
                                        <legend className={styles.label}>אורך הקוד</legend>
                                        <div className={styles.segmented}>
                                            {LENGTHS.map(n => (
                                                <button key={n} type="button" aria-pressed={length === n}
                                                    className={`${styles.segment} ${styles.segmentNarrow} ${length === n ? styles.segmentActive : ''}`}
                                                    onClick={() => changeLength(n)}>{n}</button>
                                            ))}
                                        </div>
                                    </fieldset>

                                    <fieldset className={styles.group}>
                                        <legend className={styles.label}>מה ייחשף בפתיחה</legend>
                                        <div className={styles.segmented}>
                                            {REVEAL_TYPES.map(r => (
                                                <button key={r.id} type="button" aria-pressed={revealType === r.id}
                                                    className={`${styles.segment} ${revealType === r.id ? styles.segmentActive : ''}`}
                                                    onClick={() => setRevealType(r.id)}><Icon name={r.icon} size="xs" /> {r.label}</button>
                                            ))}
                                        </div>
                                    </fieldset>

                                    <label className={styles.field}>
                                        <span className={styles.label}>כותרת (אופציונלי)</span>
                                        <input className={styles.input} value={revealTitle} maxLength={80} onChange={e => setRevealTitle(e.target.value)}
                                            placeholder="למשל: היומן שבתוך התיבה" />
                                    </label>

                                    {revealType === 'image' ? (
                                        <div className={styles.field}>
                                            <span className={styles.label}>התמונה שתיחשף</span>
                                            <ImageGalleryPicker label="התמונה שתיחשף בפתיחה" value={revealAssetId} sources={['popup']} uploadKind="popup"
                                                onChange={(asset) => setRevealAssetId(String(asset.id))} />
                                        </div>
                                    ) : (
                                        <label className={styles.field}>
                                            <span className={styles.label}>{revealType === 'scroll' ? 'תוכן המגילה שתיפתח' : 'הטקסט שיופיע'}</span>
                                            <textarea className={styles.textarea} value={revealText} onChange={e => setRevealText(e.target.value)}
                                                placeholder={revealType === 'scroll' ? 'המשך הסיפור...' : 'למשל: הקוד לדלת הבאה הוא 4-1-7'} />
                                        </label>
                                    )}
                                </>
                            )}
                        </div>

                        {/* תצוגה מקדימה חיה: קובעים את הקוד בסיבוב, כמו השחקן */}
                        {type === 'lock' && (
                            <div className={styles.preview}>
                                <p className={styles.previewTitle}>קבעי את הקוד בסיבוב המנעול</p>
                                <CodeLock
                                    key={`${variant}-${symbolSet}-${length}`}
                                    variant={variant}
                                    symbolSet={symbolSet}
                                    length={length}
                                    value={code}
                                    onChange={setCode}
                                    onTurn={playClick}
                                />
                                <div className={styles.codeSummary} aria-label="הקוד שנבחר">
                                    <span className={styles.codeLabel}>הקוד:</span>
                                    <span className={styles.codeGlyphs} dir={codeDirection(symbolSet)}>
                                    {code.length === 0 && <span className={styles.codeEmpty}>עוד לא נקבע</span>}
                                    {code.map((symbol, i) => <LockGlyph key={i} symbol={symbol} className={styles.codeGlyph} />)}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    {type === 'map' && <MapEditor value={mapDraft} onChange={setMapDraft} />}
                    {type === 'flashlight' && <FlashlightEditor value={flashDraft} onChange={setFlashDraft} title={label.trim()} />}
                    {type === 'audio' && (
                        <fieldset className={styles.group}>
                            <legend className={styles.label}>מה יתנגן בתיבת הנגינה</legend>
                            <AudioPicker value={audio} onChange={setAudio} bed={bed} onBedChange={setBed} />
                        </fieldset>
                    )}

                    <p className={styles.error} role="alert">{error}</p>

                    <div className={styles.actions}>
                        <button type="submit" className={styles.save} disabled={saving}>
                            {saving ? 'שומר...' : isEdit ? 'שמירת השינויים' : 'שמירת האלמנט'}
                        </button>
                        <button type="button" className={styles.cancel} onClick={onClose}>ביטול</button>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default ElementEditor;
