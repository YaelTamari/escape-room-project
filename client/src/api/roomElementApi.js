import { apiClient } from './apiClient';

// דרך apiClient, כדי שהטוקן יצורף אוטומטית (הנתיבים מוגנים למנהלים בלבד)
export const getRoomElements = async (roomId) => {
    return await apiClient(`/rooms/${roomId}/elements`);
};

export const createRoomElement = async (roomId, elementData) => {
    return await apiClient(`/rooms/${roomId}/elements`, 'POST', elementData);
};

// עריכת אלמנט קיים: אותם שדות כמו ביצירה (השרת בודק הכל מחדש)
export const updateRoomElement = async (id, elementData) => {
    return await apiClient(`/rooms/elements/${id}`, 'PUT', elementData);
};

export const deleteRoomElement = async (id) => {
    return await apiClient(`/rooms/elements/${id}`, 'DELETE');
};
