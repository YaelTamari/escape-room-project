import React, { useEffect, useRef, useState } from 'react';
import ParchmentSurface from '../Parchment/ParchmentSurface';
import LockPuzzleDialog from '../LockPuzzle/LockPuzzleDialog';
import SoundPlayer from '../SoundPlayer/SoundPlayer';
import MapCanvas, { MapPin } from './MapCanvas';
import MapArt from './MapArt';
import InkWriting from './InkWriting';
import LockCloseup from './LockCloseup';
import { ART_LABELS } from './mapLabels';
import { parseJson } from './mapPath';
import { revealStation, unlockStation, openStation } from '../../api/gameApi';
import styles from './TreasureMap.module.css';

const stationName = (station) => station.label || ART_LABELS[station.art] || 'תחנה';

// סדר הכניסה של המפה (שניות): הקלף נפרש ← האייקונים מופיעים אחד אחרי השני ← השביל נמתח ביניהם
const UNROLL = 0.85;          // משך פרישת הקלף (.sheet ב-CSS)
const ICON_STEP = 0.12;       // הפרש בין אייקון לאייקון
const ICON_DURATION = 0.5;    // משך ה"נחיתה" של כל אייקון (stationEnter ב-CSS)
const enterDelay = (index) => UNROLL + index * ICON_STEP;
const pathDelayFor = (count) => enterDelay(Math.max(0, count - 1)) + ICON_DURATION;

// משתני CSS לתחנה: מתי היא מופיעה, וסיבוב האיור
const stationVars = (station, index) => ({
    '--enter-delay': `${enterDelay(index)}s`,
    '--station-rot': `${station.rotation || 0}deg`
});

/**
 * מה שנחשף מתחת לחפץ זז, על הקלף עצמו:
 * מגילה קטנה (בלחיצה נפתחת המגילה המלאה), קוד חרוט בדיו, או X אדום.
 */
const UnderReveal = ({ station, under, onOpenScroll }) => {
    const size = station.size * 0.8;
    if (under.type === 'scroll') {
        return (
            <MapPin as="button" type="button" x={station.x} y={station.y} size={size} className={`${styles.under} ${styles.underButton}`}
                onClick={() => onOpenScroll({ title: under.title || stationName(station), text: under.text })}
                aria-label={`מגילה שהסתתרה מתחת ל${stationName(station)}`}>
                <MapArt name="scroll" />
            </MapPin>
        );
    }
    if (under.type === 'x') {
        return (
            <MapPin x={station.x} y={station.y} size={size} className={styles.under}>
                <MapArt name="x" label="X מסמן את המקום" />
                {under.text && <InkWriting text={under.text} start={0.6} className={styles.underNote} />}
            </MapPin>
        );
    }
    return (
        <MapPin x={station.x} y={station.y} size={Math.max(size, 16)} className={`${styles.under} ${styles.engravedPin}`}>
            <InkWriting text={under.text} start={0.45} step={0.07} className={styles.engraved} />
        </MapPin>
    );
};

/**
 * המפה האינטראקטיבית בחדר: קלף חרוך עם רקע, שביל ותחנות.
 * element: אלמנט המפה מהשרת (config עם התחנות, בלי הסודות)
 * opened:  { [stationId]: { under } | { reveal } } — מה שכבר נפתח בסיבוב הזה (נשמר ב-PlayRoom)
 * onOpened(stationId, data) · onRevealScroll({ title, text }) · playSfx · onClose
 */
const TreasureMap = ({ element, opened = {}, onOpened, onRevealScroll, playSfx, onClose }) => {
    const config = parseJson(element.config) || {};
    const stations = config.stations || [];
    const [lockStation, setLockStation] = useState(null);
    const [closeupStation, setCloseupStation] = useState(null);   // תקריב המנעול לפני הקודן
    const [soundStation, setSoundStation] = useState(null);   // תחנת שמע שמתנגנת (12ה)
    const [busyId, setBusyId] = useState('');
    const [message, setMessage] = useState('');
    // חפצים שכבר הוזזו לפני שהמפה נפתחה: מוצגים במקומם החדש בלי אנימציה
    const movedBefore = useRef(new Set(Object.keys(opened)));
    const closeRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const dialogRef = useRef(null);

    useEffect(() => {
        closeRef.current?.focus({ preventScroll: true });
        // Esc סוגר את המפה רק כשהיא החלון העליון. אם מעליה פתוחים מנעול או מגילה, הם נסגרים קודם
        const handleKey = (e) => {
            if (e.key !== 'Escape') return;
            const dialogs = document.querySelectorAll('[aria-modal="true"]');
            if (dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current();
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    const moveObject = async (station) => {
        if (busyId || opened[station.id]) return;
        setBusyId(station.id);
        setMessage('');
        try {
            const res = await revealStation(element.id, station.id);
            playSfx('objectSlide');         // חפץ כבד (עץ / אבן) שנגרר על הקלף
            onOpened(station.id, { under: res.under });
        } catch (err) {
            setMessage(err?.message || 'החפץ לא זז. נסו שוב.');
        } finally {
            setBusyId('');
        }
    };

    const renderStation = (station, index) => {
        const vars = stationVars(station, index);
        const name = stationName(station);
        const data = opened[station.id];

        if (station.mode === 'marker') {
            return (
                <MapPin key={station.id} x={station.x} y={station.y} size={station.size} vars={vars} className={`${styles.station} ${styles.enter}`}>
                    <MapArt name={station.art} label={name} />
                </MapPin>
            );
        }

        if (station.mode === 'movable') {
            const moved = !!data;
            const classes = [
                styles.station, styles.enter, styles.interactive,
                moved ? styles[`moved_${station.direction}`] : '',
                moved && movedBefore.current.has(station.id) ? styles.noAnim : ''
            ].filter(Boolean).join(' ');
            return (
                <React.Fragment key={station.id}>
                    {moved && <UnderReveal station={station} under={data.under} onOpenScroll={onRevealScroll} />}
                    <MapPin as="button" type="button" x={station.x} y={station.y} size={station.size} vars={vars} className={classes}
                        onClick={() => moveObject(station)} disabled={moved || busyId === station.id}
                        aria-label={moved ? `${name} (הוזז)` : `הזז את ${name}`}>
                        <MapArt name={station.art} />
                    </MapPin>
                    {!moved && <MapPin x={station.x} y={station.y} size={station.size * 1.5} className={styles.halo} aria-hidden="true" />}
                </React.Fragment>
            );
        }

        // audio: תחנה שמשמיעה הקלטה (מפות ישנות בלבד: האפשרות הוסרה מהעורך). הלחיצה פותחת את הנגן
        if (station.mode === 'audio') {
            return (
                <React.Fragment key={station.id}>
                    <MapPin as="button" type="button" x={station.x} y={station.y} size={station.size} vars={vars}
                        className={`${styles.station} ${styles.enter} ${styles.interactive}`}
                        onClick={() => setSoundStation(station)}
                        aria-label={`${name}: השמעת הקלטה`}>
                        <MapArt name={station.art} />
                    </MapPin>
                    <MapPin x={station.x} y={station.y} size={station.size * 1.5} className={styles.halo} aria-hidden="true" />
                </React.Fragment>
            );
        }

        // locked: חפץ נעול. הלחיצה פותחת קודם תקריב של המנעול המעוטר, וממנו את הקודן.
        // תחנה שכבר נפתחה בסיבוב הזה: ישר לחלון, שמציג את התוכן
        return (
            <React.Fragment key={station.id}>
                <MapPin as="button" type="button" x={station.x} y={station.y} size={station.size} vars={vars}
                    className={`${styles.station} ${styles.enter} ${styles.interactive}`}
                    onClick={() => (data ? setLockStation(station) : setCloseupStation(station))}
                    aria-label={data ? `${name} (נפתח)` : `${name}: נעול בקוד`}>
                    <MapArt name={station.art} />
                </MapPin>
                <MapPin x={station.x} y={station.y} size={station.size * 1.5} className={styles.halo} aria-hidden="true" />
            </React.Fragment>
        );
    };

    return (
        <div className={styles.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="treasure-map-title" className={styles.dialog}>
                <ParchmentSurface className={styles.sheet}>
                    <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="סגירת המפה">×</button>
                    <h2 id="treasure-map-title" className={styles.title}>{element.button_label}</h2>

                    <MapCanvas config={config} animatePath pathDelay={pathDelayFor(stations.length)}>
                        {stations.map((st, i) => (
                            // תווית מתחת לכל איור: נכתבת אות-אחר-אות, מיד אחרי שהאיור שלה הופיע
                            st.label ? (
                                <MapPin key={`label-${st.id}`} x={st.x} y={st.y + st.size * 0.85} size={Math.max(st.size * 1.8, 16)} className={styles.labelPin}>
                                    <InkWriting text={st.label} start={enterDelay(i) + 0.3} className={styles.label} />
                                </MapPin>
                            ) : null
                        ))}
                        {stations.map(renderStation)}
                    </MapCanvas>

                    <p className={styles.message} role="status" aria-live="polite">{message}</p>
                </ParchmentSurface>
            </div>

            {soundStation && (
                <SoundPlayer
                    key={soundStation.id}
                    title={stationName(soundStation)}
                    url={soundStation.audio?.url}
                    onClose={() => setSoundStation(null)}
                />
            )}

            {closeupStation && (
                <LockCloseup
                    key={closeupStation.id}
                    title={stationName(closeupStation)}
                    hint={closeupStation.lock?.hint}
                    playSfx={playSfx}
                    onOpenKeypad={() => { setLockStation(closeupStation); setCloseupStation(null); }}
                    onClose={() => setCloseupStation(null)}
                />
            )}

            {lockStation && (
                <LockPuzzleDialog
                    key={lockStation.id}
                    title={stationName(lockStation)}
                    config={lockStation.lock}
                    hint={lockStation.lock?.hint}
                    unlocked={!!opened[lockStation.id]}
                    unlock={(code) => unlockStation(element.id, lockStation.id, code)}
                    open={() => (opened[lockStation.id]?.reveal
                        ? Promise.resolve({ reveal: opened[lockStation.id].reveal })
                        : openStation(element.id, lockStation.id))}
                    playSfx={playSfx}
                    onUnlocked={(reveal) => onOpened(lockStation.id, { reveal })}
                    onRevealScroll={onRevealScroll}
                    onClose={() => setLockStation(null)}
                />
            )}
        </div>
    );
};

export default TreasureMap;
