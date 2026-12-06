import React, { useState, useContext } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { loginUser } from '../../api/authApi';
import { AuthContext } from '../../context/auth';
import PasswordField from '../../components/AuthUI/PasswordField';
import ui from '../../components/AuthUI/AuthUI.module.css';
import Icon from '../../components/Icon/Icon';

// התחברות עם שם משתמש או אימייל + סיסמה
const Login = () => {
    const [identifier, setIdentifier] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const { authenticate, user } = useContext(AuthContext);
    const navigate = useNavigate();

    if (user) {
        return <Navigate to={user.role === 'developer' ? '/developer' : '/lobby'} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            const data = await loginUser(identifier.trim(), password);
            if (data.success) {
                authenticate(data.user, data.token);
                navigate(data.user.role === 'developer' ? '/developer' : '/lobby', { replace: true });
            } else {
                setError(data.message || 'הפרטים שהוזנו שגויים.');
            }
        } catch (err) {
            setError(err?.message || 'אירעה שגיאה בהתחברות. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={ui.page}>
            <div className={ui.card}>
                <h1 className={ui.title}>ברוכים השבים</h1>
                <p className={ui.subtitle}>התחברו כדי להמשיך במסע <Icon name="castle" /></p>

                <form onSubmit={handleSubmit} className={ui.form} noValidate>
                    <div className={ui.field}>
                        <label htmlFor="login-identifier" className={ui.label}>שם משתמש או אימייל</label>
                        <input id="login-identifier" type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                            autoComplete="username" required className={ui.input} />
                    </div>
                    <PasswordField label="סיסמה" value={password} onChange={setPassword} autoComplete="current-password" />

                    {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}

                    <button type="submit" className={ui.goldButton} disabled={busy || !identifier.trim() || !password}>
                        {busy ? 'פותחים את השער...' : 'היכנס'}
                    </button>
                </form>

                <p className={ui.footer}>
                    עדיין אין לך משתמש? <Link to="/register" className={ui.link}>הירשם כאן</Link>
                </p>
            </div>
        </div>
    );
};

export default Login;
