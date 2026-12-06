// =====================================================================
// אייקוני הממשק (server/public/assets/ui-icons, נבנים ב-scripts/build_ui_icons.py)
// ואייקון לכל סוג אלמנט בתיבת הכלים ובעורכים
// =====================================================================
import { assetUrl } from '../../config';

export const uiIcon = (name) => assetUrl(`/assets/ui-icons/${name}.png`);
export const propImage = (name) => assetUrl(`/assets/props/${name}.png`);

export const UI_ICONS = {
    chest: uiIcon('chest'),
    chestOpen: uiIcon('chest-open'),
    hint: uiIcon('hint'),
    trash: uiIcon('trash'),
    soundOn: uiIcon('sound-on'),
    soundOff: uiIcon('sound-off')
};

// לכל סוג אלמנט: שם האייקון שלו (לתיבת הכלים, לעורך ולרשימת האלמנטים)
export const TYPE_ICON_NAMES = {
    lock: 'lock',
    map: 'map',
    image: 'painting',
    audio: 'mic',
    scroll: 'scroll',
    flashlight: 'lantern1'
};

export const toolIconFor = (elementType) => uiIcon(TYPE_ICON_NAMES[elementType] || 'painting');
