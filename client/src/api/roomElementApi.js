import { apiClient } from './apiClient';

// דרך apiClient, כדי שהטוקן יצורף אוטומטית (הנתיבים מוגנים למנהלים בלבד)
export const getRoomElements = async (roomId) => {
    return await apiClient(`/rooms/${roomId}/elements`);
};

export const createRoomElement = async (roomId, elementData) => {
    return await apiClient(`/rooms/${roomId}/elements`, 'POST', elementData);
};

export const deleteRoomElement = async (id) => {
    return await apiClient(`/rooms/elements/${id}`, 'DELETE');
};
