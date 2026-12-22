import React, { useEffect, useRef, useState } from 'react';
import styles from './GoogleButton.module.css';

// =====================================================================
// כפתור "המשך עם Google" (Google Identity Services).
// ---------------------------------------------------------------------
// Google מציג את הכפתור ואת חלון הבחירה בחשבון, ומחזיר credential: ID Token חתום.
// אנחנו רק מעבירים אותו לשרת, והשרת בודק אותו מול Google. בדפדפן לא מחליטים כלום לפי התוכן שלו.
// בלי VITE_GOOGLE_CLIENT_ID (למשל בפיתוח) הכפתור לא מוצג בכלל.
// =====================================================================

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let scriptPromise = null;

const loadScript = () => {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (!scriptPromise) {
        scriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = SCRIPT_SRC;
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => { scriptPromise = null; reject(new Error('gsi')); };
            document.head.appendChild(script);
        });
    }
    return scriptPromise;
};

/**
 * onCredential(credential): נקרא כש-Google החזיר אישור. text: 'signin_with' / 'signup_with' / 'continue_with'
 */
const GoogleButton = ({ onCredential, text = 'continue_with', disabled = false }) => {
    const holderRef = useRef(null);
    const callbackRef = useRef(onCredential);
    callbackRef.current = onCredential;
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!GOOGLE_CLIENT_ID) return undefined;
        let cancelled = false;
        loadScript().then(() => {
            if (cancelled || !holderRef.current) return;
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: (response) => callbackRef.current?.(response.credential),
                ux_mode: 'popup',
                cancel_on_tap_outside: true,
                itp_support: true
            });
            // רוחב הכפתור בפיקסלים (Google לא מקבל אחוזים): כרוחב הטופס, עד 400
            const width = Math.min(400, Math.max(220, Math.round(holderRef.current.getBoundingClientRect().width)));
            window.google.accounts.id.renderButton(holderRef.current, {
                type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill',
                text, locale: 'he', logo_alignment: 'center', width
            });
        }).catch(() => { if (!cancelled) setFailed(true); });
        return () => { cancelled = true; };
    }, [text]);

    if (!GOOGLE_CLIENT_ID) return null;

    return (
        <div className={styles.wrap}>
            <div className={styles.divider} aria-hidden="true"><span>או</span></div>
            {failed ? (
                <p className={styles.failed} role="status">לא הצלחנו לטעון את ההתחברות עם Google. בדקו את החיבור ונסו לרענן.</p>
            ) : (
                <div ref={holderRef} className={`${styles.holder} ${disabled ? styles.disabled : ''}`} />
            )}
        </div>
    );
};

export default GoogleButton;
