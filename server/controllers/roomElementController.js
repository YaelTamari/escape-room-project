import { sendServerError } from '../utils/httpErrors.js';
import RoomElement from '../models/roomElementModel.js';
import { validateLockInput } from '../services/lockRules.js';

// סוגים שאפשר ליצור היום. השאר (movable, map, audio) יתווספו בתתי-השלבים הבאים של שלב 12
const CREATABLE_TYPES = ['scroll', 'image', 'lock'];

/**
 * בודק את מה שהמפתחת שלחה (ביצירה ובעריכה) ומחזיר את השורה שתישמר ב-DB, או { error }.
 * roomId: החדר של האלמנט, כדי לוודא שהשלב שנבחר שייך אליו.
 */
const buildElementData = async (body, roomId) => {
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
