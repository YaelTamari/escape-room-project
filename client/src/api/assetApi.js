import { apiClient } from './apiClient';

export const getAssets = async (type, page = 1, limit = 10) => {
    return await apiClient(`/assets?type=${type}&page=${page}&limit=${limit}`);
};

export const getAssetById = async (assetId) => {
    return await apiClient(`/assets/${assetId}`);
};

// העלאת תמונת רקע (מנהלים בלבד). onProgress מקבל אחוז 0-100
export const uploadBackgroundImage = async (file, onProgress) => {
    const formData = new FormData();
    formData.append('image', file);
    return await apiClient('/assets/upload', 'POST', formData, { onUploadProgress: onProgress });
};
