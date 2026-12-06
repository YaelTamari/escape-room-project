import React from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar/Navbar';
import Icon from '../../components/Icon/Icon';
import { toolIconFor } from '../../components/Toolbox/toolIcons';
import styles from './Info.module.css';

// כרטיסי המדריך. icon: שם של אייקון מהממשק (server/public/assets/ui-icons)
const SECTIONS = [
    {
        id: 'start', title: 'איך מתחילים', icon: 'map',
        points: [
            'בוחרים חדר בלובי. חדר נעול נפתח כשצוברים מספיק נקודות.',
            'כל חדר בנוי משלבים. כל שלב הוא חידה, ופתרון שלה פותח את השלב הבא.',
            'אפשר לחזור לכל שלב שכבר נפתח, כדי לשפר את השיא.'
        ]
    },
    {
        id: 'time', title: 'שעון החול', icon: 'hourglass',
        points: [
            'בחדר עם שעון חול לכל שלב יש זמן משלו. החול אוזל, ובשניות האחרונות הוא פועם באדום.',
            'כשהזמן נגמר הניסיון נכשל, אבל השיא הקודם נשמר. אפשר לנסות שוב.',
            '"השהה וחזור" עוצר את השעון בדיוק באותה שנייה.'
        ],
        note: { icon: 'candle', text: 'בחדר עם נר במקום שעון אין הגבלת זמן: חושבים בנחת, אבל בלי בונוס זמן.' }
    },
    {
        id: 'score', title: 'ניקוד ושיאים', icon: 'stars',
        points: [
            'פתרון נכון שווה 7 נקודות. כל טעות מורידה 2, ופתרון נכון תמיד שווה לפחות נקודה אחת.',
            'בחדר עם שעון חול יש בונוס של עד 3 נקודות על זמן שנשאר.',
            'נספר רק השיא שלך בכל שלב, כך שאי אפשר "לחוות" נקודות.'
        ]
    },
    {
        id: 'hints', title: 'רמזים', icon: 'hint',
        points: [
            'רמז 1 מוריד נקודה אחת מציון השלב.',
            'בחלק מהשלבים יש גם "רמז הצלה" מתקדם, שעולה יותר. העלות כתובה על הכפתור.',
            'רמז שכבר נחשף נשאר פתוח, ולא מוריד שוב נקודות.'
        ]
    },
    {
        id: 'toolbox', title: 'תיבת הכלים', icon: 'chest',
        points: [
            'בצד החדר (ובטלפון בפס העליון) יש תיבת אוצר. לוחצים, והכלים של השלב צפים ממנה.',
            'הכלי האחרון שהשתמשתם בו נשאר בחוץ לגישה מהירה, וכפתור ↩ מחזיר אותו פנימה.'
        ]
    },
    {
        id: 'tools', title: 'הכלים בחדר', icon: 'magnifyingGlass',
        list: [
            { icon: toolIconFor('lock'), name: 'מנעול קודן', text: 'מסובבים גלגלות או חוגת מצפן עד הקוד הנכון.' },
            { icon: toolIconFor('map'), name: 'מפה', text: 'חפצים שזזים, תחנות נעולות, וקודים שחרוטים בקלף.' },
            { icon: toolIconFor('flashlight'), name: 'פנס / UV', text: 'מזיזים את האור בחושך, ורמזים נסתרים נדלקים.' },
            { icon: toolIconFor('audio'), name: 'תיבת נגינה', text: 'הקלטה שיש בה רמז. כדאי להקשיב טוב.' },
            { icon: toolIconFor('scroll'), name: 'מגילה', text: 'המשך הסיפור, ולפעמים גם רמז.' }
        ]
    },
    {
        id: 'stars', title: 'כוכבים והיכל התהילה', icon: 'trophy',
        points: [
            'בסוף חדר מקבלים 1–3 כוכבים: 3 מ-90% מהניקוד, 2 מ-70%.',
            'בהיכל התהילה: פודיום לשלושת הראשונים, חדרים שפוצחו, כוכבים ותגי הישג.'
        ]
    },
    {
        id: 'tips', title: 'טיפים של חוקרים ותיקים', icon: 'sparkles',
        points: [
            'קראו את הסיפור לפני החידה. הרבה פעמים הרמז מסתתר בו.',
            'בדקו את כל הכלים לפני שמבקשים רמז.',
            'אפשר להשתיק את הצלילים בכפתור הרמקול שבפס העליון.'
        ]
    }
];

/** מדריך החוקר: איך משחקים, ניקוד, רמזים, כלים והיכל התהילה — בכרטיסי זהב */
const Info = () => {
    const navigate = useNavigate();
    return (
        <div className={styles.page}>
            <Navbar />
            <main className={styles.main}>
                <header className={styles.hero}>
                    <p className={styles.kicker}><Icon name="diamond" size="lg" className={styles.heroGem} /> יומן המסע</p>
                    <h1 className={styles.title}><Icon name="book" size="lg" className={styles.titleIcon} /> <span>מדריך החוקר</span></h1>
                    <p className={styles.lead}>כל מה שצריך לדעת לפני שנכנסים אל הלא נודע</p>
                </header>

                <div className={styles.grid}>
                    {SECTIONS.map((section, i) => (
                        <article key={section.id} className={styles.card} data-index={i}>
                            <h2 className={styles.cardTitle}>
                                <span className={styles.cardIcon} aria-hidden="true">
                                    <Icon name={section.icon} size="md" />
                                </span>
                                {section.title}
                            </h2>
                            {section.points && (
                                <ul className={styles.points}>
                                    {section.points.map(p => <li key={p}>{p}</li>)}
                                </ul>
                            )}
                            {section.note && (
                                <p className={styles.note}><Icon name={section.note.icon} size="md" /> {section.note.text}</p>
                            )}
                            {section.list && (
                                <ul className={styles.tools}>
                                    {section.list.map(t => (
                                        <li key={t.name} className={styles.tool}>
                                            <img src={t.icon} alt="" aria-hidden="true" className={styles.toolIcon} />
                                            <span><b className={styles.toolName}>{t.name}</b> {t.text}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </article>
                    ))}
                </div>

                <div className={styles.cta}>
                    <button type="button" className={styles.goldButton} onClick={() => navigate('/lobby')}><Icon name="castle" /> חזרה למשחקים</button>
                </div>
            </main>
        </div>
    );
};

export default Info;
