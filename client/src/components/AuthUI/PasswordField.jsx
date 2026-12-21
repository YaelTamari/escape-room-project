import React, { useId, useState } from 'react';
import { useCssVariables } from '../../hooks/useCssVariables';
import { passwordStrength } from '../../utils/passwordRules';
import styles from './AuthUI.module.css';

/**
 * שדה סיסמה עם כפתור 👁 להצגה / הסתרה.
 * showMeter: מד חוזק חי ורשימת הכללים (בהרשמה ובהחלפת סיסמה). personal: פרטים שאסור שיופיעו בסיסמה
 */
const PasswordField = ({ label, value, onChange, autoComplete = 'current-password', showMeter = false, personal, name, required = true, invalid = false }) => {
    const [visible, setVisible] = useState(false);
    const id = useId();
    const strength = showMeter ? passwordStrength(value, personal) : null;
    const meterRef = useCssVariables({ '--strength': strength ? strength.score / 4 : 0 });

    return (
        <div className={styles.field}>
            <label htmlFor={id} className={styles.label}>{label}</label>
            <div className={styles.passwordWrap}>
                <input
                    id={id}
                    name={name}
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    autoComplete={autoComplete}
                    required={required}
                    dir="ltr"
                    aria-invalid={invalid || undefined}
                    aria-describedby={showMeter ? `${id}-rules` : undefined}
                    className={`${styles.input} ${styles.passwordInput}`}
                />
                <button type="button" className={styles.eye} onClick={() => setVisible(v => !v)}
                    aria-label={visible ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'} aria-pressed={visible}>
                    {visible ? 'הסתר' : 'הצג'}
                </button>
            </div>

            {showMeter && (
                <div id={`${id}-rules`} className={styles.meterBox} aria-live="polite">
                    <div ref={meterRef} className={`${styles.meter} ${styles[`meter${strength.score}`]}`} aria-hidden="true">
                        <span className={styles.meterFill} />
                    </div>
                    {strength.label && <span className={styles.meterLabel}>חוזק: {strength.label}</span>}
                    <ul className={styles.rules}>
                        {strength.checks.map(c => (
                            <li key={c.id} className={c.ok ? styles.ruleOk : styles.ruleMissing}>
                                <span aria-hidden="true">{c.ok ? '✓' : '•'}</span> {c.label}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default PasswordField;
