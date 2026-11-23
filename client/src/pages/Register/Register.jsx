import React, { useContext, useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { registerUser } from '../../api/authApi';
import { AuthContext } from '../../context/AuthContext';
import Modal from '../../components/Modal/Modal';
import { assetUrl } from '../../config';
import styles from './Register.module.css';

// רקע האווירה של מסכי הכניסה וההרשמה
const AUTH_BACKGROUND = assetUrl('/assets/images/עיר קסומה.webp');

const Register = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');

    const [error, setError] = useState('');
    const [isRegistered, setIsRegistered] = useState(false);

    const { authenticate, user } = useContext(AuthContext);
    const navigate = useNavigate();

    // חסימת גישה למי שכבר מחובר (אבל לא באמצע הצגת הודעת ההצלחה)
    if (user && !isRegistered) {
        return <Navigate to={user.role === 'developer' ? '/developer' : '/lobby'} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        try {
            const data = await registerUser(username, password);
            if (data.success) {
                setIsRegistered(true);
                authenticate(data.user, data.token);
            } else {
                setError(data.message || data.error || 'שגיאה בהרשמה.');
            }
        } catch (err) {
            const serverMsg = err.response?.data?.message || err.message;
            setError(serverMsg || 'אירעה שגיאה בהרשמה. אנא נסה שוב.');
        }
    };

    return (
        <div className={styles.pageWrapper} style={{ backgroundImage: `url("${AUTH_BACKGROUND}")` }}>
            <div className={styles.authBox}>
                <h2 className={styles.title}>הרשמה למערכת</h2>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <input
                        type="text"
                        placeholder="בחר שם משתמש"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        className={styles.inputField}
                    />
                    <input
                        type="password"
                        placeholder="בחר סיסמה"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className={styles.inputField}
                    />

                    <button type="submit" className={styles.submitButton}>
                        הצטרף עכשיו 🚀
                    </button>
                </form>

                <p className={styles.footerText}>
                    כבר יש לך משתמש? <Link to="/login" className={styles.link}>התחבר כאן</Link>
                </p>

                {error && (
                    <Modal
                        title="שגיאה בהרשמה"
                        titleColor="#ef4444"
                        message={error}
                        confirmText="סגור"
                        confirmType="danger"
                        onConfirm={() => setError('')}
                    />
                )}

                {isRegistered && (
                    <Modal
                        title="הרשמה הושלמה!"
                        titleColor="#10b981"
                        message="איזה כיף שהצטרפת אלינו. החשבון שלך נוצר בהצלחה!"
                        confirmText="בוא נתחיל 🚀"
                        confirmType="success"
                        onConfirm={() => navigate('/lobby', { replace: true })}
                    />
                )}
            </div>
        </div>
    );
};

export default Register;
