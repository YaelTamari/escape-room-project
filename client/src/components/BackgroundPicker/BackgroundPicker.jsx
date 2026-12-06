import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getAssetById, getAssets, uploadBackgroundImage } from '../../api/assetApi';
import { AuthContext } from '../../context/auth';
import { assetUrl } from '../../config';
import { cssUrl, useCssVariables } from '../../hooks/useCssVariables';
import { ACCEPTED_IMAGE_TYPES, prepareImageForUpload } from '../../utils/imageCompression';
import styles from './BackgroundPicker.module.css';
import Icon from '../Icon/Icon';

const PAGE_SIZE = 11; // 11 תמונות + משבצת ההעלאה = שורות מלאות של 6 / 4 / 3

// מאחד רשימות לפי id (מונע כפילויות, למשל ב-StrictMode או אחרי העלאה)
const mergeUnique = (...lists) => Array.from(new Map(lists.flat().map(a => [a.id, a])).values());

/**
 * "שער הרקעים": בחירת תמונת רקע מגלריה, או העלאת תמונה חדשה בגרירה/לחיצה.
 * value    - מזהה התמונה הנבחרת (bg_image_id)
 * onChange - נקרא עם מזהה התמונה החדשה
 * roomTitle - לתצוגה המקדימה של כרטיס הלובי
 */
const BackgroundPicker = ({ value, onChange, roomTitle }) => {
    const { user } = useContext(AuthContext);
    const fileInputRef = useRef(null);

    const [images, setImages] = useState([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loadingGallery, setLoadingGallery] = useState(true);

    const [selectedAsset, setSelectedAsset] = useState(null);
    const [newAssetIds, setNewAssetIds] = useState([]);
    const [brokenAssetIds, setBrokenAssetIds] = useState([]); // קבצים שרשומים ב-DB אבל חסרים בשרת

    const [isDragging, setIsDragging] = useState(false);
    const [uploadState, setUploadState] = useState({ status: 'idle', progress: 0 }); // idle | preparing | uploading
    const [error, setError] = useState('');

    // טעינת הגלריה בעמודים
    useEffect(() => {
        let cancelled = false;
        const loadPage = async () => {
            setLoadingGallery(true);
            try {
                const res = await getAssets('image', page, PAGE_SIZE);
                if (cancelled) return;
                setImages(prev => (page === 1 ? mergeUnique(res.assets || []) : mergeUnique(prev, res.assets || [])));
                setHasMore(Boolean(res.hasMore));
            } catch {
                if (!cancelled) setError('לא הצלחנו לטעון את גלריית הרקעים');
            } finally {
                if (!cancelled) setLoadingGallery(false);
            }
        };
        loadPage();
        return () => { cancelled = true; };
    }, [page]);

    // התמונה הנבחרת: מהגלריה, או טעינה נפרדת אם היא עוד לא בעמודים שנטענו (למשל בעריכת חדר)
    useEffect(() => {
        if (!value) { setSelectedAsset(null); return; }
        const fromGallery = images.find(img => String(img.id) === String(value));
        if (fromGallery) { setSelectedAsset(fromGallery); return; }

        let cancelled = false;
        getAssetById(value)
            .then(res => { if (!cancelled && res.asset) setSelectedAsset(res.asset); })
            .catch(() => { if (!cancelled) setSelectedAsset(null); });
        return () => { cancelled = true; };
    }, [value, images]);

    // התמונה הנבחרת תמיד מוצגת בגלריה, גם אם היא מעמוד שעוד לא נטען
    const galleryImages = selectedAsset && !images.some(img => img.id === selectedAsset.id)
        ? [selectedAsset, ...images]
        : images;

    const previewUrl = selectedAsset ? assetUrl(selectedAsset.file_url) : '';
    const previewRef = useCssVariables({ '--preview-image': cssUrl(previewUrl) });

    const isBusy = uploadState.status !== 'idle';

    const handleFile = useCallback(async (file) => {
        if (!file || isBusy) return;
        setError('');

        try {
            setUploadState({ status: 'preparing', progress: 0 });
            const prepared = await prepareImageForUpload(file);

            setUploadState({ status: 'uploading', progress: 0 });
            const res = await uploadBackgroundImage(prepared, progress =>
                setUploadState({ status: 'uploading', progress })
            );

            const asset = res.asset;
            setImages(prev => mergeUnique([asset], prev));
            setNewAssetIds(prev => [...prev, asset.id]);
            onChange(asset.id);
        } catch (err) {
            setError(err?.message || 'ההעלאה נכשלה, נסו שוב');
        } finally {
            setUploadState({ status: 'idle', progress: 0 });
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    }, [isBusy, onChange]);

    const openFileDialog = () => {
        if (!isBusy) fileInputRef.current?.click();
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!isBusy) setIsDragging(true);
    };

    const handleDragLeave = (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
    };

    const handleGalleryKeyDown = (e, assetId) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onChange(assetId);
        }
    };

    const portalClasses = [
        styles.portal,
        isDragging ? styles.portalActive : '',
        isBusy ? styles.portalBusy : ''
    ].join(' ');

    return (
        <div className={styles.picker}>
            <div className={styles.topRow}>
                {/* 1. תצוגה מקדימה חיה */}
                <div className={styles.previewPanel}>
                    <span className={styles.panelLabel}>תצוגה מקדימה</span>
                    <div ref={previewRef} className={`${styles.gamePreview} ${previewUrl ? '' : styles.previewEmpty}`}>
                        {!previewUrl && <span className={styles.emptyText}>בחרו תמונה מהגלריה או העלו חדשה</span>}
                        {previewUrl && <span className={styles.previewTag}>כך ייראה ברקע המשחק</span>}
                    </div>
                    <div className={styles.lobbyPreview}>
                        <div className={styles.lobbyThumb}>
                            {previewUrl && <img src={previewUrl} alt="" />}
                        </div>
                        <div className={styles.lobbyText}>
                            <span className={styles.lobbyTitle}>{roomTitle?.trim() || 'שם האתגר'}</span>
                            <span className={styles.lobbyCaption}>כך ייראה כרטיס החדר בלובי</span>
                        </div>
                    </div>
                </div>

                {/* 2. שער ההעלאה */}
                <div className={styles.portalPanel}>
                    <span className={styles.panelLabel}>שער ההעלאה</span>
                    <div
                        role="button"
                        tabIndex={0}
                        aria-label="העלאת תמונת רקע חדשה"
                        aria-busy={isBusy}
                        className={portalClasses}
                        onClick={openFileDialog}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFileDialog(); } }}
                        onDragOver={handleDragOver}
                        onDragEnter={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <span className={styles.portalIcon} aria-hidden="true"><Icon name={isDragging ? 'sparkles' : 'castle'} size="lg" /></span>
                        <span className={styles.portalTitle}>
                            {isDragging ? 'שחררו כדי לפתוח את השער' : 'גררו תמונה אל השער'}
                        </span>
                        <span className={styles.portalHint}>או לחצו לבחירה · JPG, PNG, WEBP עד 5MB</span>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept={ACCEPTED_IMAGE_TYPES.join(',')}
                            className={styles.hiddenInput}
                            onChange={(e) => handleFile(e.target.files?.[0])}
                            tabIndex={-1}
                        />
                    </div>

                    {isBusy && (
                        <div className={styles.progressWrap} aria-live="polite">
                            <div className={styles.progressLabel}>
                                <span>{uploadState.status === 'preparing' ? 'מכין ודוחס את התמונה...' : 'מעלה את התמונה...'}</span>
                                {uploadState.status === 'uploading' && <span>{uploadState.progress}%</span>}
                            </div>
                            <progress
                                className={styles.progressBar}
                                max="100"
                                value={uploadState.status === 'uploading' ? uploadState.progress : undefined}
                            />
                        </div>
                    )}

                    {error && <p className={styles.errorMessage} role="alert">{error}</p>}
                </div>
            </div>

            {/* 3. גלריית הרקעים */}
            <span className={styles.panelLabel}>גלריית הרקעים</span>
            <div className={styles.gallery} role="radiogroup" aria-label="בחירת תמונת רקע">
                <button
                    type="button"
                    className={styles.uploadTile}
                    onClick={openFileDialog}
                    disabled={isBusy}
                    aria-label="העלאת תמונה חדשה"
                >
                    <span aria-hidden="true">＋</span>
                </button>

                {galleryImages.map(img => {
                    const isSelected = String(img.id) === String(value);
                    const isMine = user && img.uploaded_by === user.id;
                    const isNew = newAssetIds.includes(img.id);
                    const isBroken = brokenAssetIds.includes(img.id);

                    const tileClasses = [
                        styles.tile,
                        isSelected ? styles.tileSelected : '',
                        isNew ? styles.tileNew : '',
                        isBroken ? styles.tileBroken : ''
                    ].join(' ');

                    return (
                        <div
                            key={img.id}
                            role="radio"
                            aria-checked={isSelected}
                            aria-disabled={isBroken}
                            tabIndex={isSelected || (!value && img === galleryImages[0]) ? 0 : -1}
                            title={isBroken ? `${img.name} (הקובץ חסר בשרת)` : img.name}
                            className={tileClasses}
                            onClick={() => { if (!isBroken) onChange(img.id); }}
                            onKeyDown={(e) => { if (!isBroken) handleGalleryKeyDown(e, img.id); }}
                        >
                            {isBroken ? (
                                <span className={styles.brokenText}>קובץ חסר</span>
                            ) : (
                                <img
                                    src={assetUrl(img.file_url)}
                                    alt={img.name}
                                    loading="lazy"
                                    className={styles.tileImage}
                                    onError={() => setBrokenAssetIds(prev => (prev.includes(img.id) ? prev : [...prev, img.id]))}
                                />
                            )}
                            {isSelected && <span className={styles.selectedKey} aria-hidden="true"><Icon name="sparkles" /></span>}
                            <div className={styles.tileTags}>
                                {isNew && <span className={`${styles.tag} ${styles.tagNew}`}>חדש</span>}
                                {isMine && <span className={`${styles.tag} ${styles.tagMine}`}>שלי</span>}
                            </div>
                            <span className={styles.tileName}>{img.name}</span>
                        </div>
                    );
                })}

                {hasMore && (
                    <button
                        type="button"
                        className={styles.moreTile}
                        onClick={() => setPage(p => p + 1)}
                        disabled={loadingGallery}
                    >
                        {loadingGallery ? 'טוען...' : 'עוד...'}
                    </button>
                )}
            </div>
        </div>
    );
};

export default BackgroundPicker;
