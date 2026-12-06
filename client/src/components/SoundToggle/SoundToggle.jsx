import React from 'react';
import { useSound } from '../../hooks/useSound';
import { UI_ICONS } from '../Toolbox/toolIcons';
import styles from './SoundToggle.module.css';

// כפתור השתקה/הפעלה מהיר (מוצג ב-Navbar בזמן משחק). האייקונים: רמקול דלוק / כבוי בזהב מוברש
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
            <img src={muted ? UI_ICONS.soundOff : UI_ICONS.soundOn} alt="" aria-hidden="true" className={styles.icon} draggable="false" />
        </button>
    );
};

export default SoundToggle;
