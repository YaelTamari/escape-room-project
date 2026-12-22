import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AuthContext } from '../../context/auth';
import { Link } from 'react-router-dom';
import { getMyProfile, updateMyProfile, changeMyPassword, linkGoogleAccount } from '../../api/authApi';
import GoogleButton, { GOOGLE_CLIENT_ID } from '../GoogleButton/GoogleButton';
import PasswordField from '../AuthUI/PasswordField';
import { passwordStrength } from '../../utils/passwordRules';
import ui from '../AuthUI/AuthUI.module.css';
import Icon from '../Icon/Icon';

/**
 * "האזור שלי": עדכון פרטים (שם מלא, אימייל, טלפון) והחלפת סיסמה.
 * משתמשים ותיקים (לפני מיגרציה 012) רואים שדות ריקים ויכולים להשלים אותם.
 */
const ProfileModal = ({ onClose }) => {
    const { user, updateUser } = useContext(AuthContext);
    const [tab, setTab] = useState('details');
    const [details, setDetails] = useState({ full_name: user?.full_name || '', email: user?.email || '', phone: user?.phone || '' });
    const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
    const [status, setStatus] = useState({ kind: '', text: '' });
    const [busy, setBusy] = useState(false);
    // חשבון שנפתח עם Google בלי סיסמה, והאם Google מחובר (מגיע מהשרת)
    const [account, setAccount] = useState({ hasPassword: user?.has_password !== false, googleLinked: !!user?.google_linked });
    const closeRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    // הפרטים העדכניים מהשרת (ייתכן שעודכנו במכשיר אחר)
    useEffect(() => {
        closeRef.current?.focus({ preventScroll: true });
        getMyProfile()
            .then(res => {
                if (!res?.user) return;
                setDetails({ full_name: res.user.full_name || '', email: res.user.email || '', phone: res.user.phone || '' });
                setAccount({ hasPassword: res.user.has_password !== false, googleLinked: !!res.user.google_linked });
            })
            .catch(() => {});
        const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const run = async (action, okText) => {
        setBusy(true);
        setStatus({ kind: '', text: '' });
        try {
            await action();
            setStatus({ kind: 'ok', text: okText });
        } catch (err) {
            setStatus({ kind: 'error', text: err?.message || 'הפעולה נכשלה' });
        } finally {
            setBusy(false);
        }
    };

    const saveDetails = (e) => {
        e.preventDefault();
        run(async () => {
            const res = await updateMyProfile(details);
            updateUser({ full_name: res.user.full_name, email: res.user.email, phone: res.user.phone });
        }, 'הפרטים נשמרו ✦');
    };

    const personal = { fullName: details.full_name, username: user?.username, email: details.email, phone: details.phone };
    const strong = passwordStrength(pw.next, personal).valid;
    const savePassword = (e) => {
        e.preventDefault();
        run(async () => {
            await changeMyPassword({ current_password: pw.current, new_password: pw.next, confirm_password: pw.confirm });
            setPw({ current: '', next: '', confirm: '' });
        }, 'הסיסמה הוחלפה ✦ שאר המכשירים נותקו.');
    };

    const linkGoogle = (credential) => run(async () => {
        const res = await linkGoogleAccount(credential);
        setAccount(a => ({ ...a, googleLinked: true }));
        updateUser({ google_linked: true });
        return res;
    }, 'חשבון Google חובר ✦ מעכשיו אפשר להתחבר גם איתו.');

    const setField = (name) => (e) => setDetails(prev => ({ ...prev, [name]: e.target.value }));

    return createPortal(
        <div className={ui.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={`${ui.card} ${ui.cardWide}`} role="dialog" aria-modal="true" aria-labelledby="profile-title">
                <button ref={closeRef} type="button" className={ui.close} onClick={onClose} aria-label="סגירה">×</button>
                <h2 id="profile-title" className={ui.title}>האזור שלי</h2>
                <div className={ui.profileMeta}>
                    <span className={ui.chip}>{user?.username}</span>
                    <span className={ui.chip}>{user?.role === 'developer' ? <><Icon name="wand" size="xs" /> מנהל/ת</> : <><Icon name="castle" size="xs" /> חוקר/ת</>}</span>
                    {user?.role === 'player' && <span className={ui.chip}><Icon name="stars" size="xs" /> {user?.points || 0} נקודות</span>}
                </div>

                <div className={ui.tabs} role="tablist">
                    <button type="button" role="tab" aria-selected={tab === 'details'} className={`${ui.tab} ${tab === 'details' ? ui.tabActive : ''}`}
                        onClick={() => { setTab('details'); setStatus({ kind: '', text: '' }); }}>פרטים אישיים</button>
                    <button type="button" role="tab" aria-selected={tab === 'password'} className={`${ui.tab} ${tab === 'password' ? ui.tabActive : ''}`}
                        onClick={() => { setTab('password'); setStatus({ kind: '', text: '' }); }}>החלפת סיסמה</button>
                </div>

                {tab === 'details' ? (
                    <form onSubmit={saveDetails} className={ui.form}>
                        <div className={ui.field}>
                            <label htmlFor="pf-name" className={ui.label}>שם מלא</label>
                            <input id="pf-name" value={details.full_name} onChange={setField('full_name')} autoComplete="name" required className={ui.input} />
                        </div>
                        <div className={ui.grid}>
                            <div className={ui.field}>
                                <label htmlFor="pf-email" className={ui.label}>אימייל</label>
                                <input id="pf-email" type="email" dir="ltr" value={details.email} onChange={setField('email')} autoComplete="email" required className={ui.input} />
                            </div>
                            <div className={ui.field}>
                                <label htmlFor="pf-phone" className={ui.label}>טלפון</label>
                                <input id="pf-phone" type="tel" dir="ltr" value={details.phone} onChange={setField('phone')} autoComplete="tel" required className={ui.input} />
                            </div>
                        </div>
                        <span className={ui.hint}>אפשר להתחבר גם עם האימייל במקום שם המשתמש.</span>
                        {status.text && <p className={`${ui.message} ${status.kind === 'ok' ? ui.messageOk : ui.messageError}`} role="status">{status.text}</p>}
                        <button type="submit" className={ui.goldButton} disabled={busy}>{busy ? 'שומר...' : 'שמירת הפרטים'}</button>

                        {GOOGLE_CLIENT_ID && (
                            <div className={ui.section}>
                                <h3 className={ui.sectionTitle}>התחברות עם Google</h3>
                                {account.googleLinked
                                    ? <p className={ui.hint}>✓ חשבון Google מחובר לחשבון הזה.</p>
                                    : <>
                                        <p className={ui.hint}>חברו את חשבון Google שלכם, ותוכלו להיכנס בלחיצה אחת.</p>
                                        <GoogleButton onCredential={linkGoogle} text="continue_with" disabled={busy} />
                                    </>}
                            </div>
                        )}
                    </form>
                ) : !account.hasPassword ? (
                    <div className={ui.form}>
                        <p className={ui.centerText}>החשבון נפתח עם Google, ולכן אין לו עדיין סיסמה.</p>
                        <p className={ui.centerText}>רוצים להתחבר גם עם סיסמה? בקשו קישור לבחירת סיסמה לכתובת {details.email || 'האימייל שלכם'}.</p>
                        <Link to="/forgot-password" className={ui.goldButton} onClick={onClose}>בחירת סיסמה במייל</Link>
                    </div>
                ) : (
                    <form onSubmit={savePassword} className={ui.form}>
                        <PasswordField label="הסיסמה הנוכחית" value={pw.current} onChange={(v) => setPw(p => ({ ...p, current: v }))} autoComplete="current-password" />
                        <PasswordField label="סיסמה חדשה" value={pw.next} onChange={(v) => setPw(p => ({ ...p, next: v }))} autoComplete="new-password" showMeter personal={personal} />
                        <PasswordField label="אימות הסיסמה החדשה" value={pw.confirm} onChange={(v) => setPw(p => ({ ...p, confirm: v }))} autoComplete="new-password"
                            invalid={!!pw.confirm && pw.confirm !== pw.next} />
                        {status.text && <p className={`${ui.message} ${status.kind === 'ok' ? ui.messageOk : ui.messageError}`} role="status">{status.text}</p>}
                        <button type="submit" className={ui.goldButton} disabled={busy || !pw.current || !strong || pw.next !== pw.confirm}>
                            {busy ? 'מחליף...' : 'החלפת הסיסמה'}
                        </button>
                    </form>
                )}
            </div>
        </div>,
        document.body
    );
};

export default ProfileModal;
