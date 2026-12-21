import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import FlashlightStage, { Clue, Prop } from './FlashlightStage';
import { parseJson } from '../TreasureMap/mapPath';
import { ART_LABELS } from '../TreasureMap/mapLabels';
import { LIGHT_LABELS, stampClueOf, hiddenClueOf } from './flashlightDraft';
import styles from './Flashlight.module.css';

/**
 * לאן חפץ זז מחליק: קו ישר בכיוון שנבחר בעורך, באורך של בערך רוחב החפץ (או גובהו, למעלה),
 * אבל לא מעבר לשולי הבמה. אם בכיוון שנבחר אין מספיק מקום (החפץ צמוד לקצה), הוא מחליק לכיוון ההפוך.
 * המדידה בפיקסלים מהמסך, והתוצאה ביחידות cqi (אחוז מרוחב הבמה), כך שהיא נכונה גם אחרי שינוי גודל החלון.
 */
const slideOffsetFor = (stage, prop) => {
    const el = stage?.querySelector(`[data-movable="${prop.id}"]`);
    if (!stage || !el) return { x: prop.slide === 'right' ? 15 : prop.slide === 'up' ? 0 : -15, y: prop.slide === 'up' ? -12 : 0 };
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const margin = s.width * 0.01;
    const room = {
        left: r.left - s.left - margin,
        right: s.right - r.right - margin,
        up: r.top - s.top - margin,
        down: s.bottom - r.bottom - margin
    };
    const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' };
    let dir = prop.slide || 'left';
    const want = dir === 'up' ? r.height * 0.95 : r.width;
    if (room[dir] < want * 0.6 && room[opposite[dir]] > room[dir]) dir = opposite[dir];
    const distance = Math.max(0, Math.min(want, room[dir]));
    const px = { left: [-distance, 0], right: [distance, 0], up: [0, -distance], down: [0, distance] }[dir];
    return { x: (px[0] / s.width) * 100, y: (px[1] / s.width) * 100 };
};

const KEY_STEP = 3;             // אחוזים לכל לחיצה על חץ במקלדת
const FOUND_RATIO = 0.55;       // רמז נחשב "נמצא" כשמרכז האלומה קרוב אליו עד 55% מהרדיוס

/**
 * חלון הפנס של השחקן (12ז): המשטח כמעט חשוך לגמרי, ואלומת אור עגולה עוקבת אחרי העכבר או האצבע.
 * שלוש שכבות של חדר בריחה אמיתי, בלי חלוניות שצצות מעל החפצים:
 *   1. תפאורה: רהיטים וחפצים שנראים רק באור.
 *   2. הטבעה על חפץ: סמל (חותם שעווה, מפתח...) או חריטה על פני החפץ. נחשפת כשהאלומה עוברת עליה.
 *   3. חפץ זז: כשהוא מואר הוא נדלק בזהב רך. לחיצה (או Enter) מזיזה אותו הצידה וחושפת את מה שמתחתיו.
 * רמזים חופשיים (כתב זוהר או סמל על המשטח) נשארו כמו שהיו.
 *
 * element: אלמנט 'flashlight' מהשרת (config עם המשטח, התאורה, הרמזים והחפצים)
 * config: אפשר להעביר טיוטה ישירות (תצוגה מקדימה בעורך) · playSfx · onClose
 */
const FlashlightPopup = ({ element, config: draftConfig, title, playSfx, onClose }) => {
    const config = useMemo(() => draftConfig || parseJson(element?.config) || {}, [draftConfig, element?.config]);
    const clues = useMemo(() => config.clues || [], [config]);
    // חפץ ישן עם role 'clue' מתנהג כמו הטבעה
    const props = useMemo(() => (config.props || []).map(p => (p.role === 'clue'
        ? { ...p, role: 'stamp', stamp: { dx: 0, dy: 0, scale: 34, ...(p.clue || {}) } } : p)), [config]);
    const stamps = useMemo(() => props.filter(p => p.role === 'stamp').map(stampClueOf), [props]);
    const movables = useMemo(() => props.filter(p => p.role === 'movable'), [props]);
    const [litProps, setLitProps] = useState(() => new Set());
    const litRef = useRef(litProps);
    litRef.current = litProps;
    // חפצים שהוזזו: id -> { x, y } ביחידות cqi (לאן כל אחד החליק)
    const [slid, setSlid] = useState(() => new Map());
    const light = config.light === 'warm' ? 'warm' : 'uv';
    const [found, setFound] = useState(() => new Set());
    const stageRef = useRef(null);
    const dialogRef = useRef(null);
    const closeRef = useRef(null);
    const pos = useRef({ x: 50, y: 50 });
    const slidRef = useRef(slid);
    slidRef.current = slid;
    const foundRef = useRef(found);
    foundRef.current = found;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    // רדיוס האלומה בפיקסלים לפי רוחב הבמה (מתעדכן כשהחלון משנה גודל)
    useLayoutEffect(() => {
        const stage = stageRef.current;
        if (!stage) return undefined;
        const apply = () => stage.style.setProperty('--beam-r', `${(stage.clientWidth * (config.beam || 18)) / 100}px`);
        apply();
        const observer = new ResizeObserver(apply);
        observer.observe(stage);
        return () => observer.disconnect();
    }, [config.beam]);

    // מזיזים את האלומה בלי רינדור של React: רק משתני CSS על הבמה. ובודקים אילו רמזים בתוך האור
    const moveBeam = useCallback((x, y) => {
        const stage = stageRef.current;
        if (!stage) return;
        pos.current = { x, y };
        stage.style.setProperty('--lx', `${x}%`);
        stage.style.setProperty('--ly', `${y}%`);

        const w = stage.clientWidth;
        const h = stage.clientHeight;
        const radius = (w * (config.beam || 18)) / 100;
        const distance = (px, py) => Math.hypot(((px - x) * w) / 100, ((py - y) * h) / 100);
        // רמז חופשי או הטבעה על חפץ "נמצאים" כשמרכז האלומה קרוב אליהם
        const newlyFound = [...clues, ...stamps]
            .filter(c => !foundRef.current.has(c.id) && distance(c.x, c.y) < radius * FOUND_RATIO)
            .map(c => c.id);

        // חפץ זז "מואר" כשמרכז האלומה קרוב למרכז שלו (לפי הרדיוס ולפי גודל החפץ). רק אז אפשר להזיז אותו
        const litIds = movables.filter(p => distance(p.x, p.y) < radius * FOUND_RATIO + (w * p.size) / 100 * 0.35).map(p => p.id);
        if (litIds.length !== litRef.current.size || litIds.some(id => !litRef.current.has(id))) {
            setLitProps(new Set(litIds));
        }

        if (newlyFound.length) {
            playSfx?.('clueGlow');
            setFound(prev => new Set([...prev, ...newlyFound]));
        }
    }, [clues, stamps, movables, config.beam, playSfx]);

    const onPointerMove = (e) => {
        const rect = stageRef.current.getBoundingClientRect();
        moveBeam(
            Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)),
            Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100))
        );
    };

    // הזזת חפץ מואר הצידה: צליל גרירה, והפריט שמתחתיו נחשף (ונספר כ"נמצא")
    const slideProp = useCallback((prop) => {
        if (!prop || slidRef.current.has(prop.id) || !litRef.current.has(prop.id)) return false;
        playSfx?.('objectSlide');
        const offset = slideOffsetFor(stageRef.current, prop);
        setSlid(prev => new Map(prev).set(prop.id, offset));
        const hiddenId = `${prop.id}-hidden`;
        // הפריט נדלק כשהחפץ כמעט סיים לזוז
        setTimeout(() => {
            if (foundRef.current.has(hiddenId)) return;
            playSfx?.('clueGlow');
            setFound(prev => new Set([...prev, hiddenId]));
        }, 700);
        return true;
    }, [playSfx]);

    // לחיצה על הבמה: אם יש מתחת לאצבע חפץ זז מואר, מזיזים אותו
    const onStageClick = (e) => {
        const target = e.target.closest?.('[data-movable]');
        if (target) slideProp(movables.find(p => p.id === target.dataset.movable));
    };

    // מקלדת: חיצים מזיזים את האלומה (נגישות, וגם בלי עכבר). Enter / רווח מזיזים את החפץ המואר
    const onKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            const target = movables.find(p => litRef.current.has(p.id) && !slidRef.current.has(p.id));
            if (target) { e.preventDefault(); slideProp(target); }
            return;
        }
        const moves = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] };
        if (!moves[e.key]) return;
        e.preventDefault();
        const { x, y } = pos.current;
        moveBeam(Math.min(100, Math.max(0, x + moves[e.key][0])), Math.min(100, Math.max(0, y + moves[e.key][1])));
    };

    useEffect(() => {
        playSfx?.('flashlightOn');
        moveBeam(50, 50);
        closeRef.current?.focus({ preventScroll: true });
        const handleKey = (e) => {
            if (e.key !== 'Escape') return;
            const dialogs = document.querySelectorAll('[aria-modal="true"]');
            if (dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const total = clues.length + stamps.length + movables.length;
    const hiddenItems = movables.map(hiddenClueOf);
    const allFound = total > 0 && found.size >= total;

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="flashlight-title" className={styles.dialog}>
                <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="כיבוי הפנס וסגירה">×</button>
                <h2 id="flashlight-title" className={styles.title}>{title || element?.button_label || 'פנס'}</h2>
                <p className={styles.subtitle}>
                    {LIGHT_LABELS[light]} · הזיזו את האור על פני ה{config.surface?.kind === 'scroll' ? 'מגילה' : config.surface?.kind === 'preset' ? 'מפה' : 'תמונה'} כדי לגלות מה מסתתר
                    {movables.length > 0 && ' · חפץ שנדלק בזהב אפשר להזיז בלחיצה'}
                </p>

                <FlashlightStage
                    surface={config.surface}
                    stageRef={stageRef}
                    className={`${styles.playStage} ${styles[`light_${light}`]}`}
                    tabIndex={0}
                    role="application"
                    aria-label="אזור החיפוש בחושך: הזיזו את העכבר, את האצבע או את החיצים. Enter מזיז חפץ מואר"
                    onPointerMove={onPointerMove}
                    onPointerDown={onPointerMove}
                    onClick={onStageClick}
                    onKeyDown={onKeyDown}
                >
                    {/* מה שמסתתר מאחורי חפצים זזים: מתחת לחפץ, ונגלה כשהוא זז הצידה */}
                    {hiddenItems.map(c => (
                        <Clue key={c.id} clue={c} light={light} found={found.has(c.id)}
                            className={`${styles.hiddenItem} ${found.has(c.id) ? styles.hiddenRevealed : ''}`} />
                    ))}
                    {/* החפצים, וההטבעות שעל פניהם. הכל מתחת לחושך, כך שנראה רק באור */}
                    {props.map(p => (
                        <React.Fragment key={p.id}>
                            <Prop prop={p} lit={litProps.has(p.id) && !slid.has(p.id)} slideOffset={slid.get(p.id) || null}
                                data-movable={p.role === 'movable' ? p.id : undefined} />
                            {p.role === 'stamp' && (
                                <Clue clue={stampClueOf(p)} light={light} found={found.has(`${p.id}-stamp`)}
                                    className={`${styles.stampMark} ${found.has(`${p.id}-stamp`) ? styles.stampFound : ''}`} />
                            )}
                        </React.Fragment>
                    ))}
                    {/* הרמזים החופשיים: נראים רק בתוך העיגול של האלומה (mask) */}
                    <div className={styles.clueLayer} aria-hidden="true">
                        {clues.map(c => <Clue key={c.id} clue={c} light={light} found={found.has(c.id)} />)}
                    </div>
                    {/* החושך, עם "חור" רך במקום האלומה, וגוון האור (חם או סגול) */}
                    <div className={styles.darkness} aria-hidden="true" />
                    <div className={styles.beamTint} aria-hidden="true" />
                </FlashlightStage>

                <p className={styles.counter} role="status" aria-live="polite">
                    {allFound ? '✦ כל הרמזים נמצאו ✦' : `נמצאו ${found.size} מתוך ${total}`}
                </p>
                {/* לקורא מסך: הרמזים שכבר נמצאו */}
                <ul className={styles.srOnly}>
                    {[...clues, ...stamps, ...hiddenItems].filter(c => found.has(c.id)).map(c => <li key={c.id}>{c.kind === 'text' ? c.text : `סמל: ${ART_LABELS[c.art] || c.art}`}</li>)}
                </ul>
            </div>
        </div>
    );
};

export default FlashlightPopup;
