import UserModel, { ROLES } from '../models/userModel.js';
import { sendServerError } from '../utils/httpErrors.js';

const VALID_ROLES = Object.values(ROLES);

const listUsers = async (req, res) => {
    try {
        const users = await UserModel.getAllForAdmin();
        res.json({ success: true, users, currentUserId: req.user.id });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בטעינת רשימת המשתמשים');
    }
};

const updateUserRole = async (req, res) => {
    const targetId = Number(req.params.id);
    const { role } = req.body;

    if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ success: false, message: 'מזהה משתמש לא תקין' });
    }

    if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ success: false, message: 'תפקיד לא תקין' });
    }

    if (targetId === req.user.id) {
        return res.status(400).json({ success: false, message: 'אי אפשר לשנות את ההרשאה של עצמך' });
    }

    try {
        const result = await UserModel.updateRoleSafely(targetId, role);

        if (result.error === 'not_found') {
            return res.status(404).json({ success: false, message: 'המשתמש לא נמצא' });
        }
        if (result.error === 'last_admin') {
            return res.status(409).json({ success: false, message: 'אי אפשר להוריד את המנהל/ת האחרון/ה באתר' });
        }

        const { user, unchanged } = result;
        const message = unchanged
            ? 'לא בוצע שינוי, זה כבר התפקיד של המשתמש/ת'
            : role === ROLES.DEVELOPER
                ? `${user.username} קיבל/ה את מפתח המנהלים`
                : `${user.username} חזר/ה להיות שחקן/ית`;

        res.json({ success: true, message, user, requiresRelogin: !unchanged });
    } catch (err) {
        sendServerError(res, err, 'שגיאה בעדכון ההרשאה');
    }
};

export default { listUsers, updateUserRole };
