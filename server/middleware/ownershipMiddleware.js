import RoomModel from '../models/roomModel.js';
import QuestionModel from '../models/questionModel.js';
import RoomElement from '../models/roomElementModel.js';
import { sendServerError } from '../utils/httpErrors.js';

// מוודא שהחדר שייך למנהל/ת המחובר/ת. רץ אחרי verifyToken.
// resolveRoomId מקבל את הבקשה ומחזיר את מזהה החדר (או null אם המשאב לא נמצא).
const requireRoomOwner = (resolveRoomId) => async (req, res, next) => {
    try {
        const roomId = await resolveRoomId(req);
        const room = roomId ? await RoomModel.findById(roomId) : null;

        if (!room) {
            return res.status(404).json({ success: false, message: 'החדר המבוקש לא נמצא' });
        }

        if (room.creator_id !== req.user.id) {
            return res.status(403).json({ success: false, message: 'אין לך הרשאה לנהל חדר שנוצר על ידי מנהל/ת אחר/ת' });
        }

        req.room = room;
        next();
    } catch (err) {
        sendServerError(res, err, 'שגיאה בבדיקת הרשאות לחדר');
    }
};

// החדר מגיע ישירות מהנתיב (למשל /:roomId/questions או /update/:id)
const ownsRoomParam = (paramName) => requireRoomOwner(req => req.params[paramName]);

// החדר נגזר מהשאלה (/questions/update/:id)
const ownsQuestion = requireRoomOwner(async req => {
    const question = await QuestionModel.findById(req.params.id);
    return question?.room_id ?? null;
});

// החדר נגזר מהאלמנט (/elements/:id)
const ownsElement = requireRoomOwner(async req => {
    const element = await RoomElement.findById(req.params.id);
    return element?.room_id ?? null;
});

export default { ownsRoomParam, ownsQuestion, ownsElement };
