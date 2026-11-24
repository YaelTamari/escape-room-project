// כמה כוכבים חדר שווה: 1–3, לפי אחוז סכום השיאים מתוך הניקוד המקסימלי של החדר.
// (מקסימום = 10 לשלב עם שעון חול, 7 לשלב בלי שעון)
// משותף לכרטיס בלובי ולמסך סיום החדר, כדי שהמספר יהיה זהה בשני המקומות.
export const STAR_THRESHOLDS = { three: 0.9, two: 0.7 };

export const starsFor = (bestTotal, maxTotal) => {
    if (!maxTotal || bestTotal <= 0) return 0;
    const ratio = bestTotal / maxTotal;
    if (ratio >= STAR_THRESHOLDS.three) return 3;
    if (ratio >= STAR_THRESHOLDS.two) return 2;
    return 1;
};
