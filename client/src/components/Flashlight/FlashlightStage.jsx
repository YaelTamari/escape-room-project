import React from 'react';
import ParchmentSurface from '../Parchment/ParchmentSurface';
import { MapPin } from '../TreasureMap/MapCanvas';
import MapArt from '../TreasureMap/MapArt';
import { useCssVariables, cssUrl } from '../../hooks/useCssVariables';
import { propImage } from '../Toolbox/toolIcons';
import { surfaceImageUrl } from './flashlightDraft';
import styles from './Flashlight.module.css';

/**
 * רמז נסתר אחד: טקסט זוהר או אייקון מהמפה. המיקום והגודל עוברים כמשתני CSS (דרך MapPin).
 * found: השחקן כבר האיר עליו (זוהר חזק יותר) · className: למשל מצב גרירה בעורך
 * clue.color: צבע דיו לטקסט חרוט (משתנה CSS --ink) · children: למשל מסגרת בחירה וידיות בעורך
 */
export const Clue = ({ clue, light, found = false, className = '', children, ...rest }) => (
    <MapPin x={clue.x} y={clue.y} size={clue.size}
        vars={{ '--clue-rot': `${clue.rotation || 0}deg`, '--clue-font': `${clue.size * 0.55}cqi`, '--ink': clue.color || null }}
        className={[
            styles.clue,
            styles[`clue_${light}`],
            clue.kind === 'text' ? styles.clueText : styles.clueIcon,
            clue.kind === 'text' && clue.color ? styles.inkColored : '',
            clue.kind === 'text' && clue.color === '#ffffff' ? styles.inkGlow : '',
            found ? styles.clueFound : '',
            className
        ].filter(Boolean).join(' ')}
        {...rest}>
        {clue.kind === 'text' ? <span className={styles.clueWords} dir="auto">{clue.text}</span> : <MapArt name={clue.art} />}
        {children}
    </MapPin>
);

/**
 * חפץ תפאורה בחדר (ארון, חלון, חבית...): תמונה שקופה במיקום ובגודל באחוזים.
 * lit: האלומה עליו עכשיו (לחפץ זז: זוהר זהב רך שמרמז שאפשר להזיז אותו). אין לו הילה קבועה.
 * slideOffset: { x, y } ביחידות cqi (אחוז מרוחב הבמה): לאן החפץ הזז מחליק. מחושב מראש כך שלא ייצא מהבמה
 * children: למשל מסגרת בחירה וידיות בעורך
 */
export const Prop = ({ prop, lit = false, slideOffset = null, className = '', children, ...rest }) => (
    <MapPin x={prop.x} y={prop.y} size={prop.size}
        vars={{
            '--clue-rot': `${prop.rotation || 0}deg`,
            '--slide-x': slideOffset ? `${slideOffset.x}cqi` : null,
            '--slide-y': slideOffset ? `${slideOffset.y}cqi` : null
        }}
        className={[
            styles.prop,
            prop.role === 'movable' ? styles.propMovable : '',
            prop.role === 'stamp' ? styles.propStamped : '',
            lit ? styles.propLit : '',
            slideOffset ? styles.propSlid : '',
            className
        ].filter(Boolean).join(' ')}
        {...rest}>
        <img src={propImage(prop.prop)} alt="" draggable="false" className={styles.propImage} />
        {children}
    </MapPin>
);

/**
 * המשטח שהפנס מאיר עליו (12ז), משותף לעורך ולחלון של השחקן: תמונה, מפת אוצר או מגילה,
 * ביחס קבוע של 4:3, כך שמיקום באחוזים "נופל" על אותה נקודה בכל מסך.
 * children: שכבות מעל המשטח (רמזים, חושך, אלומה) · stageRef: לחישוב מיקום העכבר
 */
const FlashlightStage = ({ surface, children, stageRef, className = '', ...rest }) => {
    const imageUrl = surfaceImageUrl(surface);
    const photoRef = useCssVariables({ '--surface-photo': cssUrl(imageUrl) });

    const content = (
        <div ref={stageRef} className={`${styles.stage} ${className}`} {...rest}>
            {imageUrl && <div ref={photoRef} className={styles.surfacePhoto} aria-hidden="true" />}
            {children}
        </div>
    );

    // מגילה: הקלף החרוך המשותף עוטף את הבמה
    return surface?.kind === 'scroll'
        ? <ParchmentSurface className={styles.scrollSurface}>{content}</ParchmentSurface>
        : content;
};

export default FlashlightStage;
