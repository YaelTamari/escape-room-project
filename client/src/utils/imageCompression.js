// הקטנה ודחיסה של תמונה בדפדפן לפני ההעלאה:
// הצלע הארוכה עד 1920px, בפורמט WebP. אם הדפדפן לא תומך ב-WebP, נשמרת כ-JPEG.
// השרת ממשיך לבדוק סוג וגודל בכל מקרה, וזו רק שכבת נוחות ומהירות.

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const MAX_DIMENSION = 1920;
const QUALITY = 0.85;

const loadBitmap = async (file) => {
    if ('createImageBitmap' in window) {
        return createImageBitmap(file);
    }
    // גיבוי לדפדפנים ישנים
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
        img.src = url;
    });
};

const canvasToBlob = (canvas, type) =>
    new Promise(resolve => canvas.toBlob(resolve, type, QUALITY));

const renameWithExtension = (name, ext) => `${name.replace(/\.[^.]+$/, '') || 'image'}.${ext}`;

/**
 * מחזיר File מוכן להעלאה, או זורק Error עם הודעה בעברית אם הקובץ לא מתאים.
 */
export const prepareImageForUpload = async (file) => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        throw new Error('אפשר להעלות רק תמונות JPG, PNG או WEBP');
    }

    let bitmap;
    try {
        bitmap = await loadBitmap(file);
    } catch {
        throw new Error('לא הצלחנו לקרוא את התמונה. ייתכן שהקובץ פגום.');
    }

    const width = bitmap.width;
    const height = bitmap.height;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (typeof bitmap.close === 'function') bitmap.close();

    let blob = await canvasToBlob(canvas, 'image/webp');
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') {
        blob = await canvasToBlob(canvas, 'image/jpeg');
        ext = 'jpg';
    }

    // אם הדחיסה לא עזרה (תמונה קטנה שכבר דחוסה), שולחים את המקור
    const compressed = blob && (scale < 1 || blob.size < file.size)
        ? new File([blob], renameWithExtension(file.name, ext), { type: blob.type })
        : file;

    if (compressed.size > MAX_UPLOAD_BYTES) {
        throw new Error('התמונה גדולה מדי גם אחרי דחיסה (מקסימום 5MB)');
    }

    return compressed;
};
