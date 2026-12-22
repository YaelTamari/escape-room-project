import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '../../api/authApi';
import { isValidEmail } from '../../utils/passwordRules';
import ui from '../../components/AuthUI/AuthUI.module.css';

/**
 * "שכחתי סיסמה": מזינים אימייל, והשרת שולח קישור חד-פעמי (60 דקות).
 * התשובה זהה תמיד, בין אם האימייל רשום ובין אם לא, כדי שאי אפשר יהיה לגלות מי רשום באתר.
 */
const ForgotPassword = () => {
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!isValidEmail(email)) {
            setError('יש להזין כתובת אימייל תקינה.');
            return;
        }
        setBusy(true);
        try {
            const data = await requestPasswordReset(email.trim());
            setSent(data.message);
        } catch (err) {
            setError(err?.message || 'לא הצלחנו לשלוח את הבקשה. נסו שוב.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={ui.page}>
            <div className={ui.card}>
                <span className={ui.bigIcon} aria-hidden="true">🗝️</span>
                <h1 className={ui.title}>שכחתי סיסמה</h1>

                {sent ? (
                    <div className={ui.form}>
                        <p className={`${ui.message} ${ui.messageOk}`} role="status">{sent}</p>
                        <p className={ui.centerText}>לא רואים את המייל? בדקו גם בתיקיית הספאם / קידומי מכירות.</p>
                        <Link to="/login" className={ui.goldButton}>חזרה להתחברות</Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className={ui.form} noValidate>
                        <p className={ui.centerText}>הזינו את כתובת האימייל של החשבון, ונשלח אליה קישור לבחירת סיסמה חדשה.</p>
                        <div className={ui.field}>
                            <label htmlFor="forgot-email" className={ui.label}>אימייל</label>
                            <input id="forgot-email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email" required className={ui.input} aria-invalid={!!error || undefined} />
                        </div>
                        {error && <p className={`${ui.message} ${ui.messageError}`} role="alert">{error}</p>}
                        <button type="submit" className={ui.goldButton} disabled={busy}>
                            {busy ? 'שולחים...' : 'שליחת קישור לאיפוס'}
                        </button>
                        <span className={ui.hint}>נרשמתם לפני שהיה אימייל בפרופיל? התחברו עם שם המשתמש והוסיפו אימייל ב„האזור שלי”.</span>
                    </form>
                )}

                <p className={ui.footer}>
                    נזכרתם? <Link to="/login" className={ui.link}>להתחברות</Link>
                </p>
            </div>
        </div>
    );
};

export default ForgotPassword;
