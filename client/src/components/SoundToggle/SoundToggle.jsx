import React from 'react';
import { useSound } from '../../hooks/useSound';
import styles from './SoundToggle.module.css';

// כפתור השתקה/הפעלה מהיר (מוצג ב-Navbar בזמן משחק)
const SoundToggle = () => {
    const { muted, toggleMute } = useSound();

    return (
        <button
            type="button"
            onClick={toggleMute}
            className={`${styles.toggle} ${muted ? styles.muted : ''}`}
            aria-pressed={muted}
            aria-label={muted ? 'הפעלת צלילים' : 'השתקת צלילים'}
            title={muted ? 'הפעלת צלילים' : 'השתקת צלילים'}
        >
            <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
        </button>
    );
};

export default SoundToggle;
