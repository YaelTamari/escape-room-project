// בדיקות הלוגיקה של הלקוח: חיבור (session), ולידציה בהרשמה, התעוררות השרת, התקנת PWA, כוכבים ושעון.
// הרצה: npm test (בתיקיית client). לא צריך שרת, MySQL או דפדפן.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { startVite } from './helpers.js';

let vite, session, rules, wake, stars, countdown;
let calls = [];
let respond;   // (config) => [status, data]
const realFetch = globalThis.fetch;

before(async () => {
    // axios עם "רשת" מדומה: כל בקשה נרשמת, והתשובה נקבעת בכל בדיקה
    axios.defaults.adapter = async (config) => {
        calls.push(config);
        const [status, data] = await respond(config);
        const response = { status, data, headers: {}, config, statusText: '' };
        if (status >= 400) throw Object.assign(new Error(`HTTP ${status}`), { response, config });
        return response;
    };
    vite = await startVite();
    session = await vite.ssrLoadModule('/src/auth/session.js');
    rules = await vite.ssrLoadModule('/src/utils/passwordRules.js');
    wake = await vite.ssrLoadModule('/src/utils/serverWake.js');
    stars = await vite.ssrLoadModule('/src/utils/stars.js');
    countdown = await vite.ssrLoadModule('/src/hooks/useCountdown.js');
});
after(async () => { globalThis.fetch = realFetch; await vite.close(); });
beforeEach(() => { calls = []; session.setAccessToken(null); });

const jwt = (secondsFromNow) => {
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })).toString('base64url');
    return `x.${payload}.y`;
};

test('חיבור: כמה בקשות רענון במקביל שולחות רק אחת, עם העוגייה ובלי טוקן בגוף', async () => {
    const token = jwt(900);
    respond = async () => [200, { accessToken: token, user: { id: 1 } }];
    const results = await Promise.all([session.refreshSession(), session.refreshSession(), session.refreshSession()]);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/api\/auth\/refresh$/);
    assert.equal(calls[0].withCredentials, true);
    assert.equal(calls[0].data, '{}');
    assert.equal(results[2].user.id, 1);
    assert.equal(session.getAccessToken(), token);
});

test('חיבור: "stale" (לשונית אחרת רעננה) מנסה שוב פעם אחת בלבד', async () => {
    respond = async () => (calls.length === 1 ? [409, { code: 'stale' }] : [200, { accessToken: jwt(900) }]);
    assert.ok(await session.refreshSession());
    assert.equal(calls.length, 2);

    calls = [];
    respond = async () => [409, { code: 'stale' }];
    assert.equal(await session.refreshSession(), null);
    assert.equal(calls.length, 2);
});

test('חיבור: עוגייה שפגה מנקה את הטוקן ומחזירה null', async () => {
    session.setAccessToken(jwt(900));
    respond = async () => [401, { message: 'expired' }];
    assert.equal(await session.refreshSession(), null);
    assert.equal(session.getAccessToken(), null);
});

test('חיבור: tokenExpiresSoon מזהה טוקן תקף, כמעט פג, פגום וחסר', () => {
    assert.equal(session.tokenExpiresSoon(jwt(600)), false);
    assert.equal(session.tokenExpiresSoon(jwt(10)), true);
    assert.equal(session.tokenExpiresSoon('לא-טוקן'), true);
    assert.equal(session.tokenExpiresSoon(null), true);
});

test('הרשמה: כללי הסיסמה, האימייל, הטלפון ושם המשתמש', () => {
    const valid = (pw, personal) => rules.passwordStrength(pw, personal).valid;
    assert.equal(valid('גשר ישן מעל נהר שקט'), true);
    assert.equal(valid('קצרה'), false);
    assert.equal(valid('aaaaaaaaaaaaaa'), false);
    assert.equal(valid('escaperoom123'), false);
    assert.equal(valid('סודות של noa בלילה', { username: 'noa' }), false);
    assert.equal(valid('ארבע ספרות 4567 כאן', { phone: '050-1234567' }), false);
    assert.equal(rules.isValidEmail('a@b.co'), true);
    assert.equal(rules.isValidEmail('a@b'), false);
    assert.equal(rules.isValidPhone('050-123-4567'), true);
    assert.equal(rules.isValidPhone('12'), false);
    assert.equal(rules.isValidUsername('נועה_7'), true);
    assert.equal(rules.isValidUsername('a b'), false);
});

test('התעוררות השרת: 503 ואז 200 ממשיך, 500 נחשב ער, ומעבר לזמן מוחזר false', async () => {
    let n = 0;
    globalThis.fetch = async (url, options) => {
        assert.match(url, /\/api\/health$/);
        assert.ok(!options.method || options.method === 'GET', 'רק GET: בקשה בטוחה לחזרה');
        n += 1;
        return { status: n === 1 ? 503 : 200 };
    };
    const attempts = [];
    assert.equal(await wake.waitForServer({ onAttempt: (a) => attempts.push(a.attempt) }), true);
    assert.deepEqual(attempts, [1]);

    globalThis.fetch = async () => ({ status: 500 });
    assert.equal(await wake.pingServer({ timeoutMs: 500 }), 'ready');

    globalThis.fetch = async () => { throw new Error('אין רשת'); };
    assert.equal(await wake.waitForServer({ deadlineMs: 500 }), false);
});

test('כוכבים ושעון: ספי הכוכבים, תצוגת הזמן ושלבי המתח', () => {
    assert.deepEqual([[0, 10], [1, 10], [7, 10], [9, 10], [5, 0]].map(([a, b]) => stars.starsFor(a, b)), [0, 1, 2, 3, 0]);
    assert.equal(countdown.formatClock(65), '1:05');
    assert.equal(countdown.getTimePhase(200, 240), 'calm');
    assert.equal(countdown.getTimePhase(30, 240), 'tense');
    assert.equal(countdown.getTimePhase(5, 240), 'final');
    assert.equal(countdown.getTimePhase(0, 240), 'expired');
});

test('התקנת PWA: ההצעה של הדפדפן נשמרת, נפתחת פעם אחת, ואייפון מזוהה רק בספארי', async () => {
    const saved = { window: globalThis.window, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
    const store = new Map();
    const nav = { userAgent: '', maxTouchPoints: 0 };
    const target = new EventTarget();
    globalThis.window = Object.assign(target, { navigator: nav, matchMedia: () => ({ matches: false }) });
    Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, configurable: true });
    try {
        const pwa = await vite.ssrLoadModule('/src/pwa/installPrompt.js');
        assert.equal(await pwa.promptInstall(), 'unavailable');

        let prompted = 0;
        const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
            prompt: async () => { prompted += 1; }, userChoice: Promise.resolve({ outcome: 'accepted' })
        });
        target.dispatchEvent(event);
        assert.equal(event.defaultPrevented, true);
        assert.equal(pwa.canPromptInstall(), true);
        assert.equal(await pwa.promptInstall(), 'accepted');
        assert.equal(await pwa.promptInstall(), 'unavailable');
        assert.equal(prompted, 1);

        nav.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1';
        assert.equal(pwa.isIosSafari(), true);
        nav.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130 Mobile Safari/604.1';
        assert.equal(pwa.isIosSafari(), false);

        assert.equal(pwa.wasDismissedRecently(), false);
        pwa.rememberDismiss();
        assert.equal(pwa.wasDismissedRecently(), true);
    } finally {
        globalThis.window = saved.window;
        for (const key of ['navigator', 'localStorage']) {
            if (saved[key]) Object.defineProperty(globalThis, key, saved[key]); else delete globalThis[key];
        }
    }
});
