import { sendServerError } from '../utils/httpErrors.js';
import RoomElement from '../models/roomElementModel.js';
import { validateLockInput } from '../services/lockRules.js';
import { validateMapInput, validateAudioInput } from '../services/mapRules.js';
import { validateFlashlightInput } from '../services/flashlightRules.js';

// סוגים שאפשר ליצור היום. 'map' (12ג+12ד) כולל גם את החפצים הזזים והנעולים, כתחנות במפה.
// 'audio' (12ה) = תיבת נגינה בצד החדר. 'movable' שב-enum לא בשימוש ישיר (חפץ זז הוא תחנה במפה)
// 'flashlight' (12ז) = פנס / אור UV על תמונה, מפה או מגילה, עם רמזים נסתרים
const CREATABLE_TYPES = ['scroll', 'image', 'lock', 'map', 'audio', 'flashlight'];

// כתובת של קובץ מהמאגר, רק אם הוא מהסוג הנכון (שמע לתחנת שמע, מפה או תמונה לרקע)
const assetUrlOfType = async (assetId, types) => {
    const asset = await RoomElement.getAsset(assetId);
    return asset && types.includes(asset.type) ? asset.file_url : null;
};

/**
 * בודק את מה שהמפתחת שלחה (ביצירה ובעריכה) ומחזיר את השורה שתישמר ב-DB, או { error }.
 * roomId: החדר של האלמנט, כדי לוודא שהשלב שנבחר שייך אליו.
 */
// מיוצא גם לסקריפט החדרים המוכנים (scripts/seedCuratedRooms.js), כדי שיעבור בדיוק את אותה בדיקה כמו העורך
export const buildElementData = async (body, roomId) => {
    const { element_type, asset_id, element_text } = body;
    const button_label = String(body.button_label || '').trim();

    if (!element_type || !button_label) return { error: 'חובה להזין סוג אלמנט ותווית לכפתור' };
    if (!CREATABLE_TYPES.includes(element_type)) return { error: 'סוג האלמנט לא נתמך' };
    if (button_label.length > 50) return { error: 'תווית הכפתור ארוכה מדי (עד 50 תווים)' };

    // שיוך לשלב: ריק = בכל השלבים. אחרת השלב חייב להיות שאלה של אותו חדר
    let question_id = null;
    if (body.question_id !== undefined && body.question_id !== null && body.question_id !== '') {
        question_id = Number(body.question_id);
        if (!Number.isInteger(question_id) || question_id <= 0 || !(await RoomElement.questionBelongsToRoom(question_id, roomId))) {
            return { error: 'השלב שנבחר לא שייך לחדר הזה' };
        }
    }

    const data = { element_type, button_label, asset_id, element_text, question_id, config: null, secret_content: null };

    // מנעול: בדיקת ההגדרות בשרת, ופיצול לחלק גלוי (config) ולחלק סודי (secret_content)
    if (element_type === 'lock') {
        const lock = validateLockInput(body);
        if (lock.error) return { error: lock.error };
        data.asset_id = null;
        data.element_text = null;
        data.config = lock.config;
        data.secret_content = lock.secret;
    }

    // מפה: התחנות מתפצלות לגלוי ולסודי. לרקע מתמונה שומרים גם את הכתובת, כדי שהשחקן יקבל אותה מוכנה
    if (element_type === 'map') {
        const map = validateMapInput(body.map);
        if (map.error) return { error: map.error };
        if (map.backgroundAssetId) {
            const url = await assetUrlOfType(map.backgroundAssetId, ['map', 'image']);
            if (!url) return { error: 'תמונת הרקע של המפה לא נמצאה' };
            map.config.background.url = url;
        }
        // תחנות שמע: הכתובת נשמרת ב-config, כדי שהשחקן יקבל אותה מוכנה
        for (const station of map.config.stations.filter(st => st.mode === 'audio')) {
            const url = await assetUrlOfType(station.audio.asset_id, ['audio']);
            if (!url) return { error: 'קובץ השמע של אחת התחנות לא נמצא' };
            station.audio.url = url;
        }
        data.asset_id = null;
        data.element_text = null;
        data.config = map.config;
        data.secret_content = map.secret;
    }

    // תיבת נגינה (12ה): הקלטה או קובץ שמע מהמאגר
    if (element_type === 'audio') {
        const audio = validateAudioInput(body.audio);
        if (audio.error) return { error: audio.error };
        const url = await assetUrlOfType(audio.assetId, ['audio']);
        if (!url) return { error: 'קובץ השמע לא נמצא' };
        data.asset_id = audio.assetId;
        data.element_text = null;
        data.config = { ...audio.config, url };
        // מנגינת רקע להקלטה: חייבת להיות אחת ממנגינות האווירה (category='ambient')
        if (audio.bedAssetId) {
            const bed = await RoomElement.getAsset(audio.bedAssetId);
            if (!bed || bed.type !== 'audio' || bed.category !== 'ambient') return { error: 'מנגינת הרקע שנבחרה לא נמצאה' };
            data.config.bed_url = bed.file_url;
        }
        data.secret_content = null;
    }

    // פנס (12ז): משטח, תאורה ורמזים נסתרים. לתמונה מהמאגר שומרים גם את הכתובת
    if (element_type === 'flashlight') {
        const light = validateFlashlightInput(body.flashlight);
        if (light.error) return { error: light.error };
        if (light.surfaceAssetId) {
            // popup: תמונות האלמנטים (מהסבב הזה). image ו-map נשארים לתאימות עם פנסים שכבר נשמרו
            const url = await assetUrlOfType(light.surfaceAssetId, ['popup', 'image', 'map']);
            if (!url) return { error: 'תמונת המשטח לא נמצאה' };
            light.config.surface.url = url;
        }
        data.asset_id = null;
        data.element_text = null;
        data.config = light.config;
        data.secret_content = null;
    }
    return { data };
};

const roomElementController = {
    getElements: async (req, res) => {
        const { roomId } = req.params;
        try {
            const elements = await RoomElement.getAllByRoomId(roomId);
            res.json(elements);
        } catch (err) {
            sendServerError(res, err, 'שגיאה בשליפת האלמנטים');
        }
    },

    createElement: async (req, res) => {
        const { roomId } = req.params;
        try {
            const built = await buildElementData(req.body, roomId);
            if (built.error) return res.status(400).json({ error: built.error });

            const insertedId = await RoomElement.create(roomId, built.data);
            res.status(201).json({ id: insertedId, message: 'האלמנט נוצר בהצלחה!' });
        } catch (err) {
            sendServerError(res, err, 'שגיאה בשמירת האלמנט');
        }
    },

    // PUT /api/rooms/elements/:id — עריכת אלמנט קיים (הבעלות כבר נבדקה ב-ownsElement)
    updateElement: async (req, res) => {
        const id = Number(req.params.id);
        try {
            const existing = await RoomElement.findById(id);
            if (!existing) return res.status(404).json({ error: 'האלמנט לא נמצא' });

            const built = await buildElementData(req.body, existing.room_id);
            if (built.error) return res.status(400).json({ error: built.error });

            await RoomElement.update(id, built.data);
            res.json({ id, message: 'האלמנט עודכן בהצלחה!' });
        } catch (err) {
            sendServerError(res, err, 'שגיאה בעדכון האלמנט');
        }
    },

    deleteElement: async (req, res) => {
        const { id } = req.params;
        try {
            const success = await RoomElement.delete(id);
            if (success) {
                res.json({ message: 'האלמנט נמחק בהצלחה' });
            } else {
                res.status(404).json({ error: 'האלמנט לא נמצא' });
            }
        } catch (err) {
            sendServerError(res, err, 'שגיאה במחיקת האלמנט');
        }
    }
};

export default roomElementController;
