import { assetUrl } from '../config';
import { cssUrl } from '../hooks/useCssVariables';

// משתני CSS גלובליים שתלויים בכתובת השרת (שקובצי CSS לא יכולים לקרוא בעצמם).
// נקבעים פעם אחת על :root בעליית האתר, ומשמשים בקובצי ה-CSS דרך var(--...).
const GLOBAL_CSS_VARIABLES = {
    // רקע הלובי: יער בערפל (design-sources/backgrounds/יער-ערפל.jpg, נבנה ב-build_ui_icons.py)
    '--lobby-background': cssUrl(assetUrl('/assets/backgrounds/lobby-forest.jpg'))
};

export const applyGlobalCssVariables = () => {
    const root = document.documentElement;
    Object.entries(GLOBAL_CSS_VARIABLES).forEach(([name, value]) => root.style.setProperty(name, value));
};
