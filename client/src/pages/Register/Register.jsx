import React, { useState, useContext } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { registerUser } from '../../api/authApi';
import { AuthContext } from '../../context/auth';
import PasswordField from '../../components/AuthUI/PasswordField';
import { passwordStrength, isValidEmail, isValidPhone } from '../../utils/passwordRules';
import ui from '../../components/AuthUI/AuthUI.module.css';

const EMPTY = { full_name: '', username: '', email: '', phone: '' };

/**
 * הרשמה מלאה: שם מלא, שם משתמש, אימייל ייחודי, טלפון, וסיסמה קפדנית
 * (מד חוזק חי, אימות סיסמה, הצגה / הסתרה). השרת בודק שוב את הכל.
 */
const Register = () => {
    const [form, setForm] = useState(EMPTY);
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [touched, setTouched] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const { authenticate, user } = useContext(AuthContext);
    const navigate = useNavigate();

    if (user) return <Navigate to="/lobby" replace />;

    const set = (name) => (e) => setForm(prev => ({ ...prev, [name]: e.target.value }));
    const touch = (name) => () => setTouched(prev => ({ ...prev, [name]: true }));

    const personal = { fullName: form.full_name, username: form.username, email: form.email, phone: form.phone };
    const strength = passwordStrength(password, personal);
    const fieldErrors = {
        full_name: form.full_name.trim().length < 2 ? 'יש לכתוב שם מלא' : '',
        username: !/^[\p{L}\d_.-]{3,30}$/u.test(form.username.trim()) ? '3–30 תווים, בלי רווחים' : '',
        email: !isValidEmail(form.email) ? 'כתובת אימייל לא תקינה' : '',
        phone: !isValidPhone(form.phone) ? 'מספר טלפון לא תקין (9–15 ספרות)' : '',
        confirm: confirm && confirm !== password ? 'הסיסמאות לא זהות' : ''
    };
    const canSubmit = !Object.values(fieldErrors).some(Boolean) && strength.valid && confirm === password && !busy;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setTouched({ full_name: true, username: true, email: true, phone: true, confirm: true });
        if (!canSubmit) return;
        setError('');
        setBusy(true);
        try {
            const data = await registerUser({ ...form, password, confirm_password: confirm });
            if (data.success) {
                authenticate(data.user, data.token);
                navigate('/lobby', { replace: true });
            } else {
                setError(data.message || 'ההרשמה נכשלה.');
            }
        } catch (err) {
            setError(err?.message || 'ההרשמה נכשלה. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    const textField = (name, label, props = {}) => (
        <div className={ui.field}>
            <label htmlFor={`reg-${name}`} className={ui.label}>{label}</label>
            <input id={`reg-${name}`} value={form[name]} onChange={set(name)} onBlur={touch(name)}
                aria-invalid={touched[name] && !!fieldErrors[name]} className={ui.input} required {...props} />
            {touched[name] && fieldErrors[name] && <span className={ui.fieldError}>{fieldErrors[name]}</span>}
        </div>
    );

    return (
        <div className={ui.page}>
            <div className={`${ui.card} ${ui.cardWide}`}>
                <h1 className={ui.title}>הצטרפות למסדר החוקרים</h1>
                <p className={ui.subtitle}>כמה פרטים, וסיסמה חזקה, והשער נפתח ✦</p>

                <form onSubmit={handleSubmit} className={ui.form} noValidate>
                    <div className={ui.grid}>
                        {textField('full_name', 'שם מלא', { autoComplete: 'name' })}
                        {textField('username', 'שם משתמש', { autoComplete: 'username', dir: 'auto' })}
                        {textField('email', 'אימייל', { type: 'email', autoComplete: 'email', dir: 'ltr' })}
                        {textField('phone', 'טלפון', { type: 'tel', autoComplete: 'tel', dir: 'ltr', placeholder: '050-1234567' })}
                    </div>

                    <PasswordField label="סיסמה" value={password} onChange={setPassword} autoComplete="new-password" showMeter personal={personal} />
                    <div className={ui.field}>
                        <PasswordField label="אימות סיסמה" value={confirm} onChange={(v) => { setConfirm(v); setTouched(t => ({ ...t, confirm: true })); }}
                            autoComplete="new-password" invalid={!!fieldErrors.confirm} />
                        {touched.confirm && fieldErrors.confirm && <span className={ui.fieldError}>{fieldErrors.confirm}</span>}
                    </div>

                    {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}

                    <button type="submit" className={ui.goldButton} disabled={!canSubmit}>
                        {busy ? 'רושמים אותך...' : 'הרשמה ✦'}
                    </button>
                </form>

                <p className={ui.footer}>
                    כבר יש לך משתמש? <Link to="/login" className={ui.link}>להתחברות</Link>
                </p>
            </div>
        </div>
    );
};

export default Register;
