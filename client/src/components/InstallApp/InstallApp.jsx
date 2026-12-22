import React, { useEffect, useState } from 'react';
import emblem from '../../assets/brand/emblem.webp';
import {
    subscribeInstall, canPromptInstall, promptInstall,
    isStandalone, isIosSafari, wasDismissedRecently, rememberDismiss
} from '../../pwa/installPrompt';
import styles from './InstallApp.module.css';

/**
 * הצעה עדינה להתקין את המשחק כאפליקציה (בלובי).
 * - כרום / אדג' / אנדרואיד: כפתור "התקנה" שפותח את חלון ההתקנה האמיתי של הדפדפן.
 * - אייפון בספארי: הסבר קצר (שיתוף ← הוספה למסך הבית), כי שם אין התקנה בלחיצה.
 * - כבר מותקן, או שהשחקנית סגרה את ההצעה ב-30 הימים האחרונים: לא מוצג כלום.
 */
const InstallApp = () => {
    const [canPrompt, setCanPrompt] = useState(canPromptInstall());
    const [hidden, setHidden] = useState(() => isStandalone() || wasDismissedRecently());
    const [showIosSteps, setShowIosSteps] = useState(false);
    const ios = isIosSafari();

    useEffect(() => subscribeInstall(() => setCanPrompt(canPromptInstall())), []);

    if (hidden || (!canPrompt && !ios)) return null;

    const dismiss = () => {
        rememberDismiss();
        setHidden(true);
    };

    const install = async () => {
        const outcome = await promptInstall();
        // 'accepted': הדפדפן מתקין, והאירוע appinstalled יסתיר את ההצעה. 'dismissed': לא מציקים שוב חודש
        if (outcome === 'dismissed') dismiss();
    };

    return (
        <aside className={styles.card} aria-label="התקנת המשחק כאפליקציה">
            <img src={emblem} alt="" className={styles.emblem} aria-hidden="true" />
            <div className={styles.text}>
                <strong className={styles.title}>EscapeMaster על מסך הבית</strong>
                <span className={styles.subtitle}>פתיחה במסך מלא, בלי שורת כתובת, כמו אפליקציה.</span>

                {ios && showIosSteps && (
                    <ol className={styles.steps}>
                        <li>לוחצים על כפתור השיתוף <span className={styles.shareGlyph} aria-hidden="true" /> בתחתית ספארי.</li>
                        <li>בוחרים „הוספה למסך הבית”.</li>
                        <li>לוחצים „הוסף”. הסמל של המשחק יופיע במסך הבית.</li>
                    </ol>
                )}
            </div>

            <div className={styles.actions}>
                {canPrompt && (
                    <button type="button" className={styles.installButton} onClick={install}>התקנה</button>
                )}
                {!canPrompt && ios && !showIosSteps && (
                    <button type="button" className={styles.installButton} onClick={() => setShowIosSteps(true)}>איך מתקינים?</button>
                )}
                <button type="button" className={styles.closeButton} onClick={dismiss} aria-label="לא עכשיו">✕</button>
            </div>
        </aside>
    );
};

export default InstallApp;
