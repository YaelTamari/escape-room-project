import { useCallback, useEffect, useState } from 'react';
import audioEngine from '../services/audioEngine';

/**
 * גישה נוחה למנוע השמע מתוך קומפוננטות:
 *   const { muted, toggleMute, playSfx } = useSound();
 *   playSfx('success');   // 'lockClick' | 'unlock' | 'success' | 'wrong' | 'scrollOpen'
 * מצב ההשתקה משותף לכל האתר ונשמר בין ביקורים.
 */
export const useSound = () => {
    const [muted, setMuted] = useState(() => audioEngine.isMuted());

    useEffect(() => audioEngine.subscribe(setMuted), []);

    const toggleMute = useCallback(() => {
        audioEngine.unlock();
        audioEngine.toggleMute();
    }, []);

    const playSfx = useCallback((name) => audioEngine.playSfx(name), []);

    return { muted, toggleMute, playSfx };
};
