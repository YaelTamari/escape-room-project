import React, { useState, useContext } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { registerUser, loginWithGoogle } from '../../api/authApi';
import { AuthContext } from '../../context/auth';
import PasswordField from '../../components/AuthUI/PasswordField';
import GoogleButton from '../../components/GoogleButton/GoogleButton';
import { passwordStrength, isValidEmail, isValidPhone, isValidUsername, PASSWORD_MIN } from '../../utils/passwordRules';
import ui from '../../components/AuthUI/AuthUI.module.css';

const EMPTY = { full_name: '', username: '', email: '', phone: '' };
const ALL_TOUCHED = { full_name: true, username: true, email: true, phone: true, confirm: true };

/**
 * הרשמה: שם מלא, שם משתמש, אימייל ייחודי, טלפון, וסיסמה של 12 תווים לפחות + אימות.
 * הבדיקות כאן רק עוזרות למלא נכון. השרת בודק שוב את הכל, ושגיאה ממנו מוצגת ליד השדה המתאים.
 */
const Register = () => {
    const [form, setForm] = useState(EMPTY);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [remember, setRemember] = useState(false);
    const [touched, setTouched] = useState({});
    const [submitted, setSubmitted] = useState(false);   // שגיאת הסיסמה מוצגת רק אחרי ניסיון שליחה (עד אז יש את רשימת הכללים)
    const [serverErrors, setServerErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const { authenticate, user, loading } = useContext(AuthContext);
    const navigate = useNavigate();

    if (loading) return <div className={ui.page} role="status" aria-label="בודקים חיבור שמור" />;
    if (user) return <Navigate to={user.role === 'developer' ? '/developer' : '/lobby'} replace />;

    const set = (name) => (e) => {
        setForm(prev => ({ ...prev, [name]: e.target.value }));
        setServerErrors(prev => ({ ...prev, [name]: '' }));
    };
    const touch = (name) => () => setTouched(prev => ({ ...prev, [name]: true }));

    const personal = { fullName: form.full_name, username: form.username, email: form.email, phone: form.phone };
    const strength = passwordStrength(password, personal);
    const fieldErrors = {
        full_name: serverErrors.full_name || (form.full_name.trim().length < 2 ? 'יש לכתוב שם מלא.' : ''),
        username: serverErrors.username || (!isValidUsername(form.username) ? '3–30 תווים: אותיות, ספרות, נקודה, מקף או קו תחתון.' : ''),
        email: serverErrors.email || (!isValidEmail(form.email) ? 'יש להזין כתובת אימייל תקינה.' : ''),
        phone: serverErrors.phone || (!isValidPhone(form.phone) ? 'מספר הטלפון אינו תקין (9–15 ספרות).' : ''),
        password: serverErrors.password || (!password ? 'יש להזין סיסמה.'
            : [...password].length < PASSWORD_MIN ? `יש להזין סיסמה באורך ${PASSWORD_MIN} תווים לפחות.`
                : !strength.valid ? 'הסיסמה לא עומדת בכללים שלמטה.' : ''),
        confirm: serverErrors.confirm_password || (confirm !== password ? 'הסיסמאות אינן תואמות.' : '')
    };
    const hasErrors = Object.values(fieldErrors).some(Boolean);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setTouched(ALL_TOUCHED);
        setSubmitted(true);
        setError('');
        if (hasErrors) {
            setError('יש לתקן את השדות המסומנים.');
            return;
        }
        setBusy(true);
        try {
            const data = await registerUser({ ...form, password, confirm_password: confirm }, remember);
            authenticate(data.user, data.accessToken);
            navigate('/lobby', { replace: true });
        } catch (err) {
            // שגיאה של שדה מסוים (למשל "שם המשתמש כבר תפוס"): מוצגת ליד השדה
            if (err?.field) setServerErrors(prev => ({ ...prev, [err.field]: err.message }));
            else setError(err?.message || 'ההרשמה נכשלה. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    const handleGoogle = async (credential) => {
        setError('');
        setBusy(true);
        try {
            const data = await loginWithGoogle(credential, remember);
            authenticate(data.user, data.accessToken);
            navigate(data.user.role === 'developer' ? '/developer' : '/lobby', { replace: true });
        } catch (err) {
            setError(err?.message || 'ההרשמה עם Google נכשלה. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    const showError = (name) => touched[name] && fieldErrors[name];

    const textField = (name, label, props = {}) => (
        <div className={ui.field}>
            <label htmlFor={`reg-${name}`} className={ui.label}>{label}</label>
            <input id={`reg-${name}`} value={form[name]} onChange={set(name)} onBlur={touch(name)}
                aria-invalid={!!showError(name)} aria-describedby={showError(name) ? `reg-${name}-error` : undefined}
                className={ui.input} required {...props} />
            {showError(name) && <span id={`reg-${name}-error`} className={ui.fieldError}>{fieldErrors[name]}</span>}
        </div>
    );

    return (
        <div className={ui.page}>
            <div className={`${ui.card} ${ui.cardWide}`}>
                <h1 className={ui.title}>הצטרפות למסדר החוקרים</h1>
                <p className={ui.subtitle}>כמה פרטים, סיסמה טובה, והשער נפתח ✦</p>

                <form onSubmit={handleSubmit} className={ui.form} noValidate>
                    <div className={ui.grid}>
                        {textField('full_name', 'שם מלא', { autoComplete: 'name' })}
                        {textField('username', 'שם משתמש', { autoComplete: 'username', dir: 'auto' })}
                        {textField('email', 'אימייל', { type: 'email', autoComplete: 'email', dir: 'ltr' })}
                        {textField('phone', 'טלפון', { type: 'tel', autoComplete: 'tel', dir: 'ltr', placeholder: '050-1234567' })}
                    </div>

                    <div className={ui.field}>
                        <PasswordField label="סיסמה" value={password}
                            onChange={(v) => { setPassword(v); setServerErrors(p => ({ ...p, password: '' })); }}
                            autoComplete="new-password" showMeter personal={personal} invalid={submitted && !!fieldErrors.password} />
                        {submitted && fieldErrors.password && <span className={ui.fieldError} role="alert">{fieldErrors.password}</span>}
                    </div>
                    <div className={ui.field}>
                        <PasswordField label="אימות סיסמה" value={confirm}
                            onChange={(v) => { setConfirm(v); setServerErrors(p => ({ ...p, confirm_password: '' })); setTouched(t => ({ ...t, confirm: true })); }}
                            autoComplete="new-password" invalid={!!showError('confirm')} />
                        {showError('confirm') && <span className={ui.fieldError}>{fieldErrors.confirm}</span>}
                    </div>

                    <label className={ui.checkbox}>
                        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                        זכור אותי במכשיר הזה
                    </label>

                    {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}

                    <button type="submit" className={ui.goldButton} disabled={busy}>
                        {busy ? 'רושמים אותך...' : 'הרשמה ✦'}
                    </button>
                </form>

                <GoogleButton onCredential={handleGoogle} text="signup_with" disabled={busy} />

                <p className={ui.footer}>
                    כבר יש לך משתמש? <Link to="/login" className={ui.link}>להתחברות</Link>
                </p>
            </div>
        </div>
    );
};

export default Register;
