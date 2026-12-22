import React, { useState, useContext } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { loginUser, loginWithGoogle } from '../../api/authApi';
import { AuthContext } from '../../context/auth';
import PasswordField from '../../components/AuthUI/PasswordField';
import GoogleButton from '../../components/GoogleButton/GoogleButton';
import ui from '../../components/AuthUI/AuthUI.module.css';
import Icon from '../../components/Icon/Icon';

const homeFor = (u) => (u.role === 'developer' ? '/developer' : '/lobby');

// התחברות עם שם משתמש או אימייל + סיסמה, או עם Google. "זכור אותי": נשארים מחוברים 30 יום
const Login = () => {
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const { authenticate, user, loading } = useContext(AuthContext);
    const navigate = useNavigate();

    // בזמן שבודקים אם יש חיבור שמור: לא מציגים טופס שעוד רגע ייעלם
    if (loading) return <div className={ui.page} role="status" aria-label="בודקים חיבור שמור" />;
    if (user) return <Navigate to={homeFor(user)} replace />;

    const finish = (data) => {
        authenticate(data.user, data.accessToken);
        navigate(homeFor(data.user), { replace: true });
    };

    const run = async (action, fallback) => {
        setError('');
        setBusy(true);
        try {
            finish(await action());
        } catch (err) {
            setError(err?.message || fallback);
        } finally {
            setBusy(false);
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!identifier.trim() || !password) {
            setError('יש להזין שם משתמש או אימייל, וסיסמה.');
            return;
        }
        run(() => loginUser(identifier.trim(), password, remember), 'אירעה שגיאה בהתחברות. נסו שוב.');
    };

    const handleGoogle = (credential) => run(() => loginWithGoogle(credential, remember), 'ההתחברות עם Google נכשלה. נסו שוב.');

    return (
        <div className={ui.page}>
            <div className={ui.card}>
                <h1 className={ui.title}>ברוכים השבים</h1>
                <p className={ui.subtitle}>התחברו כדי להמשיך במסע <Icon name="castle" /></p>

                <form onSubmit={handleSubmit} className={ui.form} noValidate>
                    <div className={ui.field}>
                        <label htmlFor="login-identifier" className={ui.label}>שם משתמש או אימייל</label>
                        <input id="login-identifier" type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                            autoComplete="username" dir="auto" required className={ui.input} />
                    </div>
                    <PasswordField label="סיסמה" value={password} onChange={setPassword} autoComplete="current-password" />

                    <div className={ui.optionsRow}>
                        <label className={ui.checkbox}>
                            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                            זכור אותי במכשיר הזה
                        </label>
                        <Link to="/forgot-password" className={ui.smallLink}>שכחתי סיסמה</Link>
                    </div>

                    {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}

                    <button type="submit" className={ui.goldButton} disabled={busy}>
                        {busy ? 'פותחים את השער...' : 'היכנס'}
                    </button>
                </form>

                <GoogleButton onCredential={handleGoogle} text="signin_with" disabled={busy} />

                <p className={ui.footer}>
                    עדיין אין לך משתמש? <Link to="/register" className={ui.link}>הירשם כאן</Link>
                </p>
            </div>
        </div>
    );
};

export default Login;
