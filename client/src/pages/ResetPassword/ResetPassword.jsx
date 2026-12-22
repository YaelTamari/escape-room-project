import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { checkResetToken, resetPassword } from '../../api/authApi';
import PasswordField from '../../components/AuthUI/PasswordField';
import { passwordStrength, PASSWORD_MIN } from '../../utils/passwordRules';
import ui from '../../components/AuthUI/AuthUI.module.css';

/**
 * /reset-password?token=...: הקישור מהמייל.
 * קודם בודקים מול השרת שהקישור תקף (לא פג, לא נוצל), ורק אז מציגים טופס סיסמה חדשה + אימות.
 * אחרי ההחלפה כל החיבורים הקיימים מתנתקים, ומתחברים מחדש עם הסיסמה החדשה.
 */
const ResetPassword = () => {
    const [params] = useSearchParams();
    const token = params.get('token') || '';
    const [state, setState] = useState(token ? 'checking' : 'invalid');   // checking / valid / expired / used / invalid / done
    const [stateMessage, setStateMessage] = useState(token ? '' : 'הקישור לא תקין. אפשר לבקש קישור חדש.');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    // הטוקן לא נשאר בשורת הכתובת (ובהיסטוריה של הדפדפן) אחרי שקראנו אותו
    useEffect(() => {
        if (token) window.history.replaceState(null, '', '/reset-password');
    }, [token]);

    useEffect(() => {
        if (!token) return undefined;
        let cancelled = false;
        checkResetToken(token)
            .then((data) => { if (!cancelled) { setState(data.state); setStateMessage(data.message || ''); } })
            .catch((err) => { if (!cancelled) { setState('invalid'); setStateMessage(err?.message || 'לא הצלחנו לבדוק את הקישור. נסו שוב.'); } });
        return () => { cancelled = true; };
    }, [token]);

    const strength = passwordStrength(password, {});
    const passwordError = !password ? 'יש להזין סיסמה.'
        : [...password].length < PASSWORD_MIN ? `יש להזין סיסמה באורך ${PASSWORD_MIN} תווים לפחות.`
            : !strength.valid ? 'הסיסמה לא עומדת בכללים שלמטה.' : '';
    const confirmError = confirm !== password ? 'הסיסמאות אינן תואמות.' : '';

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitted(true);
        setError('');
        if (passwordError || confirmError) return;
        setBusy(true);
        try {
            await resetPassword({ token, password, confirm_password: confirm });
            setState('done');
        } catch (err) {
            // הקישור פג / נוצל בינתיים: מציגים את מסך הקישור הלא תקף
            if (err?.state && err.state !== 'valid') { setState(err.state); setStateMessage(err.message); }
            else setError(err?.message || 'לא הצלחנו לעדכן את הסיסמה. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    let content;
    if (state === 'checking') {
        content = <p className={ui.centerText} role="status">בודקים את הקישור…</p>;
    } else if (state === 'done') {
        content = (
            <div className={ui.form}>
                <p className={`${ui.message} ${ui.messageOk}`} role="status">הסיסמה עודכנה בהצלחה ✦ מטעמי אבטחה נותקתם מכל המכשירים.</p>
                <Link to="/login" className={ui.goldButton}>להתחברות עם הסיסמה החדשה</Link>
            </div>
        );
    } else if (state !== 'valid') {
        content = (
            <div className={ui.form}>
                <p className={`${ui.message} ${ui.messageError}`} role="alert">
                    {stateMessage || (state === 'expired' ? 'תוקף הקישור פג. אפשר לבקש קישור חדש.' : 'הקישור לא תקין. אפשר לבקש קישור חדש.')}
                </p>
                <Link to="/forgot-password" className={ui.goldButton}>בקשת קישור חדש</Link>
            </div>
        );
    } else {
        content = (
            <form onSubmit={handleSubmit} className={ui.form} noValidate>
                <p className={ui.centerText}>בחרו סיסמה חדשה. אפשר משפט ארוך עם רווחים, לפחות {PASSWORD_MIN} תווים.</p>
                <div className={ui.field}>
                    <PasswordField label="סיסמה חדשה" value={password} onChange={setPassword} autoComplete="new-password" showMeter
                        invalid={submitted && !!passwordError} />
                    {submitted && passwordError && <span className={ui.fieldError} role="alert">{passwordError}</span>}
                </div>
                <div className={ui.field}>
                    <PasswordField label="אימות הסיסמה החדשה" value={confirm} onChange={setConfirm} autoComplete="new-password"
                        invalid={(submitted || !!confirm) && !!confirmError} />
                    {(submitted || !!confirm) && confirmError && <span className={ui.fieldError}>{confirmError}</span>}
                </div>
                {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}
                <button type="submit" className={ui.goldButton} disabled={busy}>
                    {busy ? 'מעדכנים...' : 'שמירת הסיסמה החדשה'}
                </button>
            </form>
        );
    }

    return (
        <div className={ui.page}>
            <div className={ui.card}>
                <span className={ui.bigIcon} aria-hidden="true">🔐</span>
                <h1 className={ui.title}>סיסמה חדשה</h1>
                {content}
                <p className={ui.footer}>
                    <Link to="/login" className={ui.link}>חזרה להתחברות</Link>
                </p>
            </div>
        </div>
    );
};

export default ResetPassword;
