// התקנת האפליקציה למסך הבית (PWA).
// הדפדפן שולח את האירוע beforeinstallprompt פעם אחת, מוקדם, לפעמים עוד לפני שהלובי עלה.
// לכן תופסים אותו כאן, כבר בטעינת הקוד (main.jsx מייבא את הקובץ), ושומרים אותו עד שהשחקנית לוחצת "התקנה".

let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

const DISMISS_KEY = 'installPromptDismissedAt';
const DISMISS_DAYS = 30;

if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();          // בלי הבאנר האוטומטי של הדפדפן: אנחנו מציגים כפתור משלנו
        deferredPrompt = event;
        notify();
    });

    // האירוע האמיתי של "הותקן". רק אחריו מסתירים את ההצעה (אין הודעת הצלחה מומצאת)
    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        notify();
    });
}

export const subscribeInstall = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

export const canPromptInstall = () => !!deferredPrompt;

// פותח את חלון ההתקנה של הדפדפן. מחזיר 'accepted' / 'dismissed' / 'unavailable'
export const promptInstall = async () => {
    if (!deferredPrompt) return 'unavailable';
    const event = deferredPrompt;
    deferredPrompt = null;               // אפשר להשתמש באירוע רק פעם אחת
    notify();
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
};

// כבר פתוח כאפליקציה מותקנת (Android/מחשב: display-mode, אייפון: navigator.standalone)
export const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

// אייפון/אייפד בספארי: אין beforeinstallprompt, ההתקנה ידנית (שיתוף → הוספה למסך הבית).
// iPadOS מתחזה למק, ולכן בודקים גם מגע.
export const isIosSafari = () => {
    const ua = window.navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const otherBrowser = /crios|fxios|edgios|opios/i.test(ua);   // כרום/פיירפוקס באייפון: גם שם רק ספארי מתקין
    return ios && !otherBrowser;
};

export const wasDismissedRecently = () => {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
};

export const rememberDismiss = () => localStorage.setItem(DISMISS_KEY, String(Date.now()));
