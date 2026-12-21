import React, { useEffect, useRef, useState } from 'react';
import { getAssets, uploadAudio } from '../../api/assetApi';
import { assetUrl } from '../../config';
import { useCssVariables } from '../../hooks/useCssVariables';
import styles from './AudioPicker.module.css';
import Icon from '../Icon/Icon';

const MAX_SECONDS = 60;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = 'audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/ogg,audio/mp4,audio/x-m4a,audio/aac,.mp3,.wav,.ogg,.m4a';

const formatTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// הפורמט שהדפדפן יודע להקליט: webm/opus ב-Chrome ו-Firefox, mp4 בספארי
const pickRecordingType = () => {
    if (typeof MediaRecorder === 'undefined') return null;
    return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
};

/**
 * בחירת שמע (12ה): העלאת קובץ, הקלטה מהמיקרופון (עד 60 שניות, עם טיימר והשמעה לפני שמירה), או קובץ מהמאגר.
 * value: { asset_id, url, name } · onChange(value)
 * bed / onBedChange (אופציונלי, ליטושי 12ג-12ה): "מנגינת רקע להקלטה" מתוך מנגינות האווירה,
 *   { asset_id, url, name } או null = ללא. בלי onBedChange הבחירה לא מוצגת
 */
const AudioPicker = ({ value, onChange, bed = null, onBedChange }) => {
    const [tab, setTab] = useState('record');
    const [library, setLibrary] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // הקלטה: idle → recording → recorded
    const [recState, setRecState] = useState('idle');
    const [seconds, setSeconds] = useState(0);
    const [recording, setRecording] = useState(null);     // { blob, url, type }
    const [recName, setRecName] = useState('');
    const recorderRef = useRef(null);
    const streamRef = useRef(null);
    const chunksRef = useRef([]);
    const timerRef = useRef(null);
    const startedRef = useRef(0);
    const fileRef = useRef(null);
    // כמה מהדקה כבר הוקלט: משתנה CSS לרוחב פס ההתקדמות
    const progressRef = useCssVariables({ '--progress': (seconds / MAX_SECONDS).toFixed(3) });

    // מנגינות האווירה (category=ambient), והאזנה מקדימה קצרה לאחת מהן
    const [ambient, setAmbient] = useState([]);
    const [previewId, setPreviewId] = useState(null);
    const previewRef = useRef(null);
    useEffect(() => {
        if (!onBedChange) return;
        getAssets('audio', 1, 20, 'ambient').then(d => setAmbient(d.assets || [])).catch(() => setAmbient([]));
    }, [onBedChange]);
    useEffect(() => () => previewRef.current?.pause(), []);

    const togglePreview = (asset) => {
        previewRef.current?.pause();
        if (previewId === asset.id) { setPreviewId(null); return; }
        const el = new Audio(assetUrl(asset.file_url));
        el.volume = 0.5;
        el.onended = () => setPreviewId(null);
        el.play().catch(() => setPreviewId(null));
        previewRef.current = el;
        setPreviewId(asset.id);
    };

    useEffect(() => {
        if (tab !== 'library' || library.length) return;
        getAssets('audio', 1, 40).then(d => setLibrary((d.assets || []).filter(a => a.category !== 'ambient'))).catch(() => setLibrary([]));
    }, [tab, library.length]);

    // ניקוי: עצירת המיקרופון ושחרור כתובת ההקלטה הזמנית
    useEffect(() => () => {
        clearInterval(timerRef.current);
        streamRef.current?.getTracks().forEach(t => t.stop());
    }, []);
    useEffect(() => () => { if (recording?.url) URL.revokeObjectURL(recording.url); }, [recording]);

    const select = (asset) => onChange({ asset_id: asset.id, url: asset.file_url, name: asset.name });

    const handleUpload = async (file) => {
        if (!file) return;
        setError('');
        if (file.size > MAX_BYTES) { setError('הקובץ גדול מדי (עד 10MB)'); return; }
        setBusy(true);
        try {
            const res = await uploadAudio(file);
            select(res.asset);
        } catch (err) {
            setError(err?.message || 'ההעלאה נכשלה');
        } finally {
            setBusy(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const stopRecording = () => {
        clearInterval(timerRef.current);
        if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    };

    const startRecording = async () => {
        setError('');
        const type = pickRecordingType();
        if (type === null || !navigator.mediaDevices?.getUserMedia) {
            setError('הדפדפן הזה לא תומך בהקלטה. אפשר להעלות קובץ.');
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
            chunksRef.current = [];
            recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
            recorder.onstop = () => {
                stream.getTracks().forEach(t => t.stop());
                const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
                setRecording({ blob, url: URL.createObjectURL(blob), type: blob.type });
                setRecState('recorded');
            };
            recorderRef.current = recorder;
            recorder.start();
            startedRef.current = Date.now();
            setSeconds(0);
            setRecState('recording');
            // טיימר, ועצירה אוטומטית אחרי 60 שניות
            timerRef.current = setInterval(() => {
                const s = (Date.now() - startedRef.current) / 1000;
                setSeconds(Math.min(s, MAX_SECONDS));
                if (s >= MAX_SECONDS) stopRecording();
            }, 200);
        } catch {
            setError('אין גישה למיקרופון. יש לאשר אותו בדפדפן, או להעלות קובץ.');
        }
    };

    const saveRecording = async () => {
        if (!recording) return;
        setBusy(true);
        setError('');
        try {
            const ext = recording.type.includes('mp4') ? 'm4a' : recording.type.includes('ogg') ? 'ogg' : 'webm';
            const file = new File([recording.blob], `recording.${ext}`, { type: recording.type });
            const res = await uploadAudio(file, recName.trim() || 'הקלטה');
            select(res.asset);
            setRecState('idle');
            setRecording(null);
            setRecName('');
        } catch (err) {
            setError(err?.message || 'שמירת ההקלטה נכשלה');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={styles.picker}>
            {value?.asset_id && (
                <div className={styles.current}>
                    <span className={styles.currentLabel}><Icon name="mic" /> נבחר: {value.name || 'קובץ שמע'}</span>
                    <audio className={styles.audio} controls preload="none" src={assetUrl(value.url)} />
                </div>
            )}

            <div className={styles.tabs} role="tablist" aria-label="מקור השמע">
                {[['record', 'הקלטה', 'mic'], ['upload', 'העלאת קובץ', 'scroll'], ['library', 'מהמאגר', 'book']].map(([id, label, icon]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id}
                        className={`${styles.tab} ${tab === id ? styles.tabActive : ''}`} onClick={() => setTab(id)}><Icon name={icon} size="xs" /> {label}</button>
                ))}
            </div>

            {tab === 'record' && (
                <div className={styles.panel}>
                    {recState === 'recording' ? (
                        <div className={styles.recRow}>
                            <span className={styles.recDot} aria-hidden="true" />
                            <span className={styles.timer} role="timer">{formatTime(seconds)} / {formatTime(MAX_SECONDS)}</span>
                            <span ref={progressRef} className={styles.track} aria-hidden="true">
                                <span className={styles.fill} />
                            </span>
                            <button type="button" className={styles.stopBtn} onClick={stopRecording}>■ עצירה</button>
                        </div>
                    ) : recState === 'recorded' && recording ? (
                        <div className={styles.review}>
                            <span className={styles.note}>האזיני להקלטה לפני השמירה:</span>
                            <audio className={styles.audio} controls src={recording.url} />
                            <input className={styles.input} value={recName} maxLength={80} placeholder="שם להקלטה (אופציונלי)"
                                onChange={(e) => setRecName(e.target.value)} />
                            <div className={styles.row}>
                                <button type="button" className={styles.saveBtn} onClick={saveRecording} disabled={busy}>
                                    {busy ? 'שומרת...' : 'שמירת ההקלטה'}
                                </button>
                                <button type="button" className={styles.ghostBtn} onClick={startRecording} disabled={busy}>הקלטה מחדש</button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" className={styles.recBtn} onClick={startRecording}>
                            <span className={styles.recDot} aria-hidden="true" /> התחלת הקלטה (עד דקה)
                        </button>
                    )}
                </div>
            )}

            {tab === 'upload' && (
                <div className={styles.panel}>
                    <button type="button" className={styles.recBtn} onClick={() => fileRef.current?.click()} disabled={busy}>
                        {busy ? 'מעלה...' : 'בחירת קובץ MP3 / WAV / OGG / M4A (עד 10MB)'}
                    </button>
                    <input ref={fileRef} type="file" accept={ACCEPT} className={styles.hidden} onChange={(e) => handleUpload(e.target.files?.[0])} />
                </div>
            )}

            {tab === 'library' && (
                <div className={`${styles.panel} ${styles.library}`}>
                    {library.length === 0 && <span className={styles.note}>עוד אין קובצי שמע במאגר.</span>}
                    {library.map(a => (
                        <button key={a.id} type="button" aria-pressed={value?.asset_id === a.id}
                            className={`${styles.libItem} ${value?.asset_id === a.id ? styles.libActive : ''}`} onClick={() => select(a)}>
                            <Icon name="mic" size="xs" /> {a.name}
                        </button>
                    ))}
                </div>
            )}

            {error && <p className={styles.error} role="alert">{error}</p>}

            {/* מנגינת רקע להקלטה: מתנגנת בשקט (0.22) מתחת להקלטה, במקום פסקול החדר */}
            {onBedChange && (
                <fieldset className={styles.bedBox}>
                    <legend className={styles.bedLegend}><Icon name="mic" size="xs" /> מנגינת רקע להקלטה</legend>
                    <div className={styles.bedList} role="radiogroup" aria-label="מנגינת רקע להקלטה">
                        <button type="button" role="radio" aria-checked={!bed?.asset_id}
                            className={`${styles.bedItem} ${!bed?.asset_id ? styles.bedActive : ''}`}
                            onClick={() => onBedChange(null)}>ללא</button>
                        {ambient.map(a => (
                            <span key={a.id} className={styles.bedRow}>
                                <button type="button" role="radio" aria-checked={bed?.asset_id === a.id}
                                    className={`${styles.bedItem} ${bed?.asset_id === a.id ? styles.bedActive : ''}`}
                                    onClick={() => onBedChange({ asset_id: a.id, url: a.file_url, name: a.name })}>
                                    {a.name.replace(/^אווירה:\s*/, '')}
                                </button>
                                <button type="button" className={styles.previewBtn} onClick={() => togglePreview(a)}
                                    aria-label={previewId === a.id ? `עצירת ההאזנה ל${a.name}` : `האזנה ל${a.name}`}>
                                    {previewId === a.id ? '■' : '▶'}
                                </button>
                            </span>
                        ))}
                    </div>
                    <span className={styles.note}>בזמן ההשמעה פסקול החדר מושתק, וההקלטה מתנגנת מעל המנגינה.</span>
                </fieldset>
            )}
        </div>
    );
};

export default AudioPicker;
