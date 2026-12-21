import React from 'react';
import { iconUrl, ART_LABELS } from './mapLabels';
import styles from './MapArt.module.css';

/**
 * אייקון אחד על המפה: PNG שקוף שחולץ מהאיורים שסופקו (server/public/assets/map-icons).
 * name: מפתח מ-ART_LABELS ('ship', 'chest'...) · label: טקסט חלופי (אם ריק, האייקון קישוטי)
 */
const MapArt = ({ name, className = '', label }) => (
    <img
        className={`${styles.icon} ${className}`}
        src={iconUrl(name)}
        alt={label || ''}
        aria-hidden={label ? undefined : 'true'}
        title={label ? undefined : ART_LABELS[name]}
        draggable="false"
        loading="lazy"
    />
);

export default MapArt;
