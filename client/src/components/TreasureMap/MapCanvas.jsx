import React from 'react';
import EngravedInkFilter from './EngravedInkFilter';
import { pathSegments, MAP_W, MAP_H } from './mapPath';
import { presetUrl } from './mapLabels';
import { assetUrl } from '../../config';
import { useCssVariables, cssUrl } from '../../hooks/useCssVariables';
import styles from './TreasureMap.module.css';


/**
 * שטח המפה עצמו, משותף לשחקן ולעורך: רקע, שביל מקווקו, והתחנות.
 * חייב לשבת בתוך ParchmentSurface: ממנו מגיע הפילטר של הקצוות הקרועים (parchment-torn-edges),
 * שחל גם על תמונת המפה, כך שהיא נראית כמו דף חרוך שמונח על הקלף.
 *
 * config:   { background, showPath, stations }
 * children: שכבת התחנות (כפתורים במשחק, גרירה בעורך)
 * animatePath: השביל "נמשך" בדיו כשהמפה נפתחת
 * pathDelay:   כמה שניות לחכות לפני שהשביל נמשך (אחרי שהקלף נפרש והאייקונים הופיעו)
 * onSegmentDoubleClick(index, {x, y}): בעורך — לחיצה כפולה על קטע שביל (מוסיפה נקודת עיקול)
 */
const MapCanvas = ({ config, children, animatePath = false, pathDelay = 0.7, onSegmentDoubleClick, canvasRef, className = '', ...rest }) => {
    const background = config?.background || { kind: 'plain' };
    const stations = config?.stations || [];

    const imageUrl = background.kind === 'preset' ? presetUrl(background.preset)
        : background.kind === 'asset' ? assetUrl(background.url) : null;
    const photoRef = useCssVariables({ '--map-photo': cssUrl(imageUrl) });
    const pathRef = useCssVariables({ '--path-delay': `${pathDelay}s` });

    const segments = config?.showPath ? pathSegments(stations).filter(seg => seg.d) : [];
    const path = segments.map(seg => seg.d).join(' ');

    // מיקום הלחיצה באחוזים מהמפה (לפי ה-svg, שתופס את כל שטח המפה)
    const handleDoubleClick = (e, index) => {
        const rect = e.currentTarget.ownerSVGElement.getBoundingClientRect();
        onSegmentDoubleClick(index, {
            x: Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10,
            y: Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10
        });
    };

    return (
        <div ref={canvasRef} className={`${styles.canvas} ${className}`} {...rest}>
            {imageUrl && <div ref={photoRef} className={`${styles.layer} ${styles.chart}`} aria-hidden="true" />}

            {/* השביל: viewBox ביחידות אחידות (100×75, כמו יחס המפה), כך שהקצוות שקוצרו לפי רדיוס האייקון מדויקים */}
            {path && (
                <svg ref={pathRef} className={`${styles.layer} ${styles.pathLayer}`} viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true" focusable="false">
                    {animatePath && (
                        <defs>
                            <mask id="map-path-reveal" maskUnits="userSpaceOnUse" x="-10" y="-10" width={MAP_W + 20} height={MAP_H + 20}>
                                <path className={styles.pathMask} d={path} pathLength="1" />
                            </mask>
                        </defs>
                    )}
                    <path className={styles.trail} d={path} mask={animatePath ? 'url(#map-path-reveal)' : undefined} />
                </svg>
            )}

            {/* בעורך: "פס תפיסה" שקוף ורחב לכל קטע, כדי שלחיצה כפולה על הקו תוסיף נקודת עיקול */}
            {onSegmentDoubleClick && segments.length > 0 && (
                <svg className={`${styles.layer} ${styles.hitLayer}`} viewBox={`0 0 ${MAP_W} ${MAP_H}`} aria-hidden="true" focusable="false">
                    {segments.map(seg => (
                        <path key={seg.index} className={styles.hitPath} d={seg.d} onDoubleClick={(e) => handleDoubleClick(e, seg.index)}>
                            <title>לחיצה כפולה מוסיפה נקודת עיקול</title>
                        </path>
                    ))}
                </svg>
            )}

            {children}
            <EngravedInkFilter />
        </div>
    );
};

/**
 * מיקום של דבר אחד על המפה (תחנה, תווית, נקודת אחיזה).
 * x, y: מרכז באחוזים · size: רוחב באחוזים מרוחב המפה. הערכים עוברים כמשתני CSS.
 * vars: משתני CSS נוספים (למשל --enter-delay לסדר ההופעה, --station-rot לסיבוב)
 */
export const MapPin = ({ x, y, size, vars, className = '', as: Tag = 'div', children, ...rest }) => {
    const ref = useCssVariables({ '--x': `${x}%`, '--y': `${y}%`, '--size': `${size}%`, ...vars });
    return <Tag ref={ref} className={`${styles.pin} ${className}`} {...rest}>{children}</Tag>;
};

export default MapCanvas;
