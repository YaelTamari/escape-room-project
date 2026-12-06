import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../../context/auth';
import { getLeaderboard } from '../../api/gameApi';
import LeaderboardModal from './LeaderboardModal';

/**
 * "🏆 היכל התהילה" מכל מקום (למשל ממסך סיום החדר): טוען את הטבלה מהשרת ופותח את החלון הקופץ.
 * עד שהנתונים מגיעים לא מוצג כלום, ואם הטעינה נכשלה החלון נסגר.
 */
const HallOfFameModal = ({ onClose }) => {
    const { user } = useContext(AuthContext);
    const [data, setData] = useState(null);

    useEffect(() => {
        let cancelled = false;
        getLeaderboard()
            .then(res => { if (!cancelled) (res?.success ? setData(res) : onClose()); })
            .catch(() => { if (!cancelled) onClose(); });
        return () => { cancelled = true; };
    }, [onClose]);

    if (!data) return null;
    return (
        <LeaderboardModal
            onClose={onClose}
            backLabel="חזרה למסך הסיום"
            leaders={data.leaders}
            me={data.me}
            meName={user?.username}
            hiddenAsDeveloper={data.hiddenAsDeveloper}
        />
    );
};

export default HallOfFameModal;
