import React, { useEffect, useRef, useState } from 'react';
import { getAssetById, getAssets, uploadBackgroundImage } from '../../api/assetApi';
import { ACCEPTED_IMAGE_TYPES, prepareImageForUpload } from '../../utils/imageCompression';
import { assetUrl } from '../../config';
import Icon from '../Icon/Icon';
import styles from './ImageGalleryPicker.module.css';

/**
 * גלריית תמונות ויזואלית עם משבצת "＋ העלאת תמונה חדשה" (גרירה או בחירת קובץ),
 * באותה חוויה כמו שער הרקעים. מחליפה את רשימות הבחירה הנגללות בעורכים.
 *
 * value:      מזהה התמונה הנבחרת (מספר או מחרוזת)
 * onChange(asset): נקרא עם { id, name, file_url }
 * sources:    אילו סוגי נכסים להציג, לפי הסדר (למשל ['popup', 'image'])
 * uploadKind: לאיזה סוג נשמרת תמונה שמעלים ('popup' / 'image' / 'map')
 * label:      כותרת מעל הגלריה (לנגישות)
 */
const ImageGalleryPicker = ({ value, onChange, sources = ['popup'], uploadKind = 'popup', label = 'בחירת תמונה' }) => {
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dragging, setDragging] = useState(false);
    const [progress, setProgress] = useState(null);     // null = לא מעלים · 0–100 בזמן העלאה
    const [error, setError] = useState('');
    const fileRef = useRef(null);
    const sourcesKey = sources.join(',');

    useEffect(() => {
        let cancelled = false;
        Promise.all(sourcesKey.split(',').map(type => getAssets(type, 1, 50).catch(() => ({ assets: [] }))))
            .then(results => {
                if (cancelled) return;
                const merged = new Map(results.flatMap(r => r.assets || []).map(a => [a.id, a]));
                setImages([...merged.values()]);
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [sourcesKey]);

    // תמונה שכבר נבחרה בעבר מסוג אחר (למשל רקע חדר, לפני שהגלריות הופרדו): מוצגת בראש הגלריה עם תג "נוכחית",
    // כדי שהמנהלת תראה מה נבחר ולא תאבד את הבחירה. תמונות חדשות נבחרות רק מתמונות החלונות.
    const [legacy, setLegacy] = useState(null);
    useEffect(() => {
        if (loading || !value || images.some(img => String(img.id) === String(value))) { setLegacy(null); return undefined; }
        let cancelled = false;
        getAssetById(value)
            .then(res => { if (!cancelled) setLegacy(res?.asset || (res?.id ? res : null)); })
            .catch(() => { if (!cancelled) setLegacy(null); });
        return () => { cancelled = true; };
    }, [value, images, loading]);
    const shown = legacy ? [legacy, ...images] : images;

    const upload = async (file) => {
        if (!file) return;
        setError('');
        if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
            setError('אפשר להעלות רק JPG, PNG או WEBP');
            return;
        }
        setProgress(0);
        try {
            const prepared = await prepareImageForUpload(file);
            const res = await uploadBackgroundImage(prepared, (p) => setProgress(p), uploadKind);
            setImages(prev => [res.asset, ...prev.filter(a => a.id !== res.asset.id)]);
            onChange(res.asset);
        } catch (err) {
            setError(err?.message || 'ההעלאה נכשלה, נסו שוב');
        } finally {
            setProgress(null);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const onDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        upload(e.dataTransfer.files?.[0]);
    };

    return (
        <div className={styles.picker} role="group" aria-label={label}>
            <div className={styles.grid}>
                {/* משבצת ההעלאה: לחיצה פותחת בחירת קובץ, ואפשר גם לגרור לכאן תמונה */}
                <button
                    type="button"
                    className={`${styles.tile} ${styles.uploadTile} ${dragging ? styles.dragging : ''}`}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    disabled={progress !== null}
                >
                    {progress !== null ? (
                        <span className={styles.uploadText}>מעלה... {Math.round(progress)}%</span>
                    ) : (
                        <>
                            <Icon name={dragging ? 'sparkles' : 'painting'} size="md" />
                            <span className={styles.uploadText}>＋ העלאת תמונה חדשה</span>
                            <span className={styles.uploadHint}>או גררו לכאן</span>
                        </>
                    )}
                </button>
                <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(',')} className={styles.hidden}
                    onChange={(e) => upload(e.target.files?.[0])} />

                {shown.map(img => {
                    const selected = String(value) === String(img.id);
                    return (
                        <button key={img.id} type="button" title={img.name} aria-pressed={selected}
                            className={`${styles.tile} ${selected ? styles.selected : ''}`}
                            onClick={() => onChange(img)}>
                            <img src={assetUrl(img.file_url)} alt={img.name} loading="lazy" className={styles.thumb} />
                            <span className={styles.name}>{img === legacy ? `נוכחית · ${img.name}` : img.name}</span>
                        </button>
                    );
                })}
            </div>
            {loading && <p className={styles.note}>טוען את הגלריה...</p>}
            {!loading && images.length === 0 && <p className={styles.note}>עוד אין תמונות. העלו את הראשונה.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
    );
};

export default ImageGalleryPicker;
