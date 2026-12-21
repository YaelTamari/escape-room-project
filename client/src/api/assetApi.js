import { apiClient } from './apiClient';

// category (אופציונלי): למשל 'ambient' = רק מנגינות האווירה (מיגרציה 009)
export const getAssets = async (type, page = 1, limit = 10, category = '') => {
    const categoryParam = category ? `&category=${encodeURIComponent(category)}` : '';
    return await apiClient(`/assets?type=${type}&page=${page}&limit=${limit}${categoryParam}`);
};

export const getAssetById = async (assetId) => {
    return await apiClient(`/assets/${assetId}`);
};

// העלאת תמונה (מנהלים בלבד). onProgress מקבל אחוז 0-100.
// kind='map': מפה למפה האינטראקטיבית, שנשמרת בנפרד מרקעי החדרים (12ג+12ד)
export const uploadBackgroundImage = async (file, onProgress, kind = 'image') => {
    const formData = new FormData();
    formData.append('kind', kind);
    formData.append('image', file);
    return await apiClient('/assets/upload', 'POST', formData, { onUploadProgress: onProgress });
};

// העלאת קובץ שמע או הקלטה מהמיקרופון (12ה). name: שם להקלטה (אופציונלי)
export const uploadAudio = async (file, name = '', onProgress) => {
    const formData = new FormData();
    if (name) formData.append('name', name);
    formData.append('audio', file);
    return await apiClient('/assets/upload-audio', 'POST', formData, { onUploadProgress: onProgress });
};
