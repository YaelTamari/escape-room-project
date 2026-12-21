import React from 'react';
import { uiIcon } from '../Toolbox/toolIcons';
import styles from './Icon.module.css';

/**
 * אייקון מעוצב מהממשק (PNG שקוף ב-server/public/assets/ui-icons), במקום אימוג'י.
 * name:  'scroll' | 'lock' | 'map' | 'mic' | 'lantern' | 'painting' | 'hint' | 'trash' | 'hourglass' | 'candle'
 *        'castle' | 'stars' | 'trophy' | 'crown' | 'book' | 'diamond' | 'sparkles' | 'chest' | 'sound-on' | 'sound-off'
 * size:  'xs' | 'sm' (ברירת מחדל, בגובה השורה) | 'md' | 'lg' | 'xl'
 * label: טקסט חלופי. בלי label האייקון קישוטי (aria-hidden), כי הטקסט שלידו כבר אומר מה הוא
 * tone:  'silver' | 'bronze' (גוון CSS, למשל לגביע במקומות 2–3)
 */
const Icon = ({ name, size = 'sm', label, tone, className = '' }) => (
    <img
        src={uiIcon(name)}
        alt={label || ''}
        aria-hidden={label ? undefined : 'true'}
        draggable="false"
        className={[styles.icon, styles[size], tone ? styles[tone] : '', className].filter(Boolean).join(' ')}
    />
);

export default Icon;
