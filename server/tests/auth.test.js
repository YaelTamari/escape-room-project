// בדיקות V2 לחיבור: ולידציה בהרשמה, עוגיית refresh (rotation, שימוש חוזר, יציאה, תוקף),
// התחברות עם Google (עם אימות מדומה), ואיפוס סיסמה במייל (תקף, פג, נוצל, לא תקין).
// רצות מול ה-DB המקומי בלבד, עם משתמשים זמניים (test_auth_*) שנמחקים בסוף. הרצה: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import db from '../config/db.js';
import UserModel from '../models/userModel.js';
import { googleVerifier } from '../services/googleAuth.js';
import { emailService } from '../services/email/emailService.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];
const isLocalDb = LOCAL_HOSTS.includes(process.env.DB_HOST || 'localhost');
const dbReady = isLocalDb && await db.query('SELECT 1').then(() => true, () => false);
const skip = !isLocalDb ? 'DB_HOST אינו מקומי: הבדיקות לא רצות מול DB בענן'
    : !dbReady ? 'MySQL המקומי לא רץ: הפעילי אותו ונסי שוב' : false;

const PREFIX = `test_auth_${Date.now().toString(36)}`;
const PASSWORD = 'גשר ישן מעל נהר שקט 42';
let server, base;
const sentEmails = [];
const realSend = emailService.send;
const realVerify = googleVerifier.verify;

// בקשה לשרת. cookie: עוגיית refresh לשליחה. מחזיר גם את העוגייה החדשה (אם נקבעה) ואת כותרת Set-Cookie
const call = async (path, { method = 'POST', body, cookie, token, origin } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = `em_refresh=${cookie}`;
    if (token) headers.Authorization = `Bearer ${token}`;
    if (origin) headers.Origin = origin;
    const res = await fetch(`${base}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.get('set-cookie') || '';
    const match = setCookie.match(/em_refresh=([^;]*)/);
    return { status: res.status, body: await res.json(), setCookie, cookie: match ? match[1] : undefined };
};

let counter = 0;
const newDetails = (overrides = {}) => {
    counter += 1;
    return {
        full_name: 'בודקת אוטומטית',
        username: `${PREFIX}_${counter}`,
        email: `${PREFIX}_${counter}@example.test`,
        phone: '0501234567',
        password: PASSWORD,
        confirm_password: PASSWORD,
        ...overrides
    };
};
const register = (details, remember = false) => call('/auth/register', { body: { ...details, remember } });
const userRow = async (username) => (await db.query('SELECT * FROM users WHERE username = ?', [username]))[0][0];

before(() => {
    if (skip) return;
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
    emailService.send = async (message) => { sentEmails.push(message); return { id: 'test' }; };
});

after(async () => {
    emailService.send = realSend;
    googleVerifier.verify = realVerify;
    if (skip) { await db.end(); return; }
    try {
        // CASCADE: מוחק גם את החיבורים ואת קישורי האיפוס של משתמשי הבדיקה
        await db.query('DELETE FROM users WHERE username LIKE ? OR email LIKE ?', [`${PREFIX}%`, `${PREFIX}%`]);
    } finally {
        server.close();
        await db.end();
    }
});

// מחכה שמייל האיפוס (שנשלח ברקע, אחרי התשובה) יגיע
const waitForEmail = async (count) => {
    for (let i = 0; i < 50 && sentEmails.length < count; i++) await new Promise(r => setTimeout(r, 40));
    return sentEmails[count - 1];
};
const tokenFromEmail = (message) => message.html.match(/reset-password\?token=([A-Za-z0-9_-]+)/)[1];


// ---------------------------------------------------------------------
// ולידציה בהרשמה
// ---------------------------------------------------------------------
test('הרשמה: אימייל לא תקין, סיסמה קצרה וסיסמאות לא תואמות נדחות בהודעה בעברית', { skip }, async () => {
    let res = await register(newDetails({ email: 'not-an-email' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'email');
    assert.equal(res.body.message, 'יש להזין כתובת אימייל תקינה.');

    res = await register(newDetails({ password: 'Short1!x', confirm_password: 'Short1!x' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'יש להזין סיסמה באורך 12 תווים לפחות.');

    res = await register(newDetails({ confirm_password: `${PASSWORD}!` }));
    assert.equal(res.status, 400);
    assert.equal(res.body.message, 'הסיסמאות אינן תואמות.');

    res = await register(newDetails({ email: '' }));
    assert.equal(res.status, 400);
    assert.equal(res.body.field, 'email');
});

test('הרשמה מוצלחת: עוגיית refresh מאובטחת, ושם משתמש / אימייל כפולים נדחים', { skip }, async () => {
    const details = newDetails();
    const res = await register(details, true);
    assert.equal(res.status, 201);
    assert.ok(res.body.accessToken);
    assert.equal(res.body.user.role, 'player');
    assert.match(res.setCookie, /HttpOnly/i);
    assert.match(res.setCookie, /SameSite=Strict/i);
    assert.match(res.setCookie, /Path=\/api\/auth/);
    assert.match(res.setCookie, /Max-Age=2592000/);                 // "זכור אותי": 30 יום

    const row = await userRow(details.username);
    assert.ok(row.password.startsWith('v2$'), 'הסיסמה נשמרת בפורמט החדש');
    const [[session]] = await db.query('SELECT remember, TIMESTAMPDIFF(DAY, NOW(), expires_at) AS days FROM refresh_sessions WHERE user_id = ?', [row.id]);
    assert.equal(session.remember, 1);
    assert.ok(session.days >= 29);

    let dup = await register({ ...newDetails(), username: details.username });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.message, 'שם המשתמש כבר תפוס.');
    dup = await register({ ...newDetails(), email: details.email.toUpperCase() });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.message, 'כתובת האימייל כבר קיימת במערכת.');
});

test('סיסמה ארוכה (מעל 72 בתים) נבדקת במלואה, בלי חיתוך', { skip }, async () => {
    const long = 'א'.repeat(60);                                     // 120 בתים, יותר ממה ש-bcrypt קורא
    const details = newDetails({ password: `${long}-סוף-1`, confirm_password: `${long}-סוף-1` });
    assert.equal((await register(details)).status, 201);
    const wrongEnd = await call('/auth/login', { body: { identifier: details.username, password: `${long}-סוף-2` } });
    assert.equal(wrongEnd.status, 401);
    const ok = await call('/auth/login', { body: { identifier: details.email, password: `${long}-סוף-1` } });
    assert.equal(ok.status, 200);
});


// ---------------------------------------------------------------------
// חיבור שנשמר
// ---------------------------------------------------------------------
test('התחברות בלי "זכור אותי": עוגיית session (בלי Max-Age) לחיבור של יום', { skip }, async () => {
    const details = newDetails();
    await register(details);
    const res = await call('/auth/login', { body: { identifier: details.username, password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.ok(res.cookie);
    assert.doesNotMatch(res.setCookie, /Max-Age/i);
    const row = await userRow(details.username);
    const [[s]] = await db.query('SELECT TIMESTAMPDIFF(HOUR, NOW(), expires_at) AS hours FROM refresh_sessions WHERE token_hash = SHA2(?, 256)', [res.cookie]);
    assert.ok(s.hours >= 23 && s.hours <= 24, `חיבור רגיל ליום (${s.hours} שעות)`);
    const wrong = await call('/auth/login', { body: { identifier: row.email, password: 'סיסמה לא נכונה בכלל' } });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.message, 'הפרטים שהוזנו שגויים.');
});

test('משתמש ותיק עם סיסמה גלויה מתחבר, והסיסמה מגובבת מחדש', { skip }, async () => {
    const username = `${PREFIX}_legacy`;
    await UserModel.create(username, 'old-plain-pass', 'player');
    const res = await call('/auth/login', { body: { username, password: 'old-plain-pass' } });
    assert.equal(res.status, 200);
    assert.ok((await userRow(username)).password.startsWith('v2$'));
    assert.equal((await call('/auth/login', { body: { username, password: 'old-plain-pass' } })).status, 200);
});

test('refresh: מחליף טוקן, טוקן ישן שחוזר אחרי זמן חוסם את כל החיבור', { skip }, async () => {
    const details = newDetails();
    const first = await register(details, true);

    const r1 = await call('/auth/refresh', { cookie: first.cookie });
    assert.equal(r1.status, 200);
    assert.ok(r1.body.accessToken);
    assert.equal(r1.body.user.username, details.username);
    assert.ok(r1.cookie && r1.cookie !== first.cookie, 'עוגייה חדשה');
    assert.match(r1.setCookie, /Max-Age=/);                           // "זכור אותי" נשמר ברענון

    // מיד אחרי ההחלפה (שתי לשוניות במקביל): נדחה, אבל החיבור לא נחסם
    const race = await call('/auth/refresh', { cookie: first.cookie });
    assert.equal(race.status, 401);
    assert.equal(race.body.code, 'stale');
    assert.equal(race.setCookie, '', 'לא מוחקים את העוגייה החדשה של הלשונית השנייה');

    // אחרי חלון החסד: זה כבר חשד לגניבה, וכל המשפחה נחסמת, כולל הטוקן החדש
    await db.query('UPDATE refresh_sessions SET rotated_at = NOW() - INTERVAL 5 MINUTE WHERE token_hash = SHA2(?, 256)', [first.cookie]);
    const reuse = await call('/auth/refresh', { cookie: first.cookie });
    assert.equal(reuse.body.code, 'reused');
    const afterReuse = await call('/auth/refresh', { cookie: r1.cookie });
    assert.equal(afterReuse.status, 401);
    assert.equal(afterReuse.body.code, 'revoked');
});

test('refresh: בלי עוגייה, עוגייה לא מוכרת, וחיבור שפג', { skip }, async () => {
    assert.equal((await call('/auth/refresh')).body.code, 'missing');
    assert.equal((await call('/auth/refresh', { cookie: 'not-a-real-token' })).body.code, 'invalid');

    const res = await register(newDetails());
    await db.query('UPDATE refresh_sessions SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE token_hash = SHA2(?, 256)', [res.cookie]);
    const expired = await call('/auth/refresh', { cookie: res.cookie });
    assert.equal(expired.status, 401);
    assert.equal(expired.body.code, 'expired');
    assert.match(expired.setCookie, /em_refresh=;/, 'העוגייה נמחקת');
});

test('יציאה מבטלת את החיבור בשרת', { skip }, async () => {
    const res = await register(newDetails(), true);
    const out = await call('/auth/logout', { cookie: res.cookie });
    assert.equal(out.status, 200);
    assert.match(out.setCookie, /em_refresh=;/);
    assert.equal((await call('/auth/refresh', { cookie: res.cookie })).body.code, 'revoked');
});

test('הגנת CSRF: בקשה מאתר זר לנתיבי החיבור נחסמת', { skip }, async () => {
    const previous = process.env.CLIENT_ORIGIN;
    process.env.CLIENT_ORIGIN = 'https://allowed.example';
    try {
        const evil = await call('/auth/refresh', { origin: 'https://evil.example' });
        assert.equal(evil.status, 403);
        const fine = await call('/auth/refresh', { origin: 'https://allowed.example' });
        assert.equal(fine.body.code, 'missing');
    } finally {
        if (previous === undefined) delete process.env.CLIENT_ORIGIN; else process.env.CLIENT_ORIGIN = previous;
    }
});

test('החלפת סיסמה מנתקת מכשירים אחרים ואת טוקני הגישה הישנים, והמכשיר הנוכחי נשאר מחובר', { skip }, async () => {
    const details = newDetails();
    const deviceA = await register(details, true);
    const deviceB = await call('/auth/login', { body: { identifier: details.username, password: PASSWORD } });

    const next = 'מגדלור כחול בלילה סוער 77';
    const changed = await call('/auth/me/password', {
        method: 'PUT', token: deviceA.body.accessToken, cookie: deviceA.cookie,
        body: { current_password: PASSWORD, new_password: next, confirm_password: next }
    });
    assert.equal(changed.status, 200, changed.body.message);
    assert.ok(changed.cookie);
    assert.match(changed.setCookie, /Max-Age=/, '"זכור אותי" של המכשיר נשמר');

    // הטוקן החדש עובד מיד (גם באותה שנייה), הישנים לא
    assert.equal((await call('/auth/me', { method: 'GET', token: changed.body.accessToken })).status, 200);
    assert.equal((await call('/auth/me', { method: 'GET', token: deviceB.body.accessToken })).status, 401);
    assert.equal((await call('/auth/refresh', { cookie: deviceB.cookie })).body.code, 'revoked');
    assert.equal((await call('/auth/refresh', { cookie: changed.cookie })).status, 200);
});


// ---------------------------------------------------------------------
// Google (האימות של Google מדומה: verify מוחלף בתשובה קבועה)
// ---------------------------------------------------------------------
const mockGoogle = (identity) => { googleVerifier.verify = async () => identity; };

test('Google: משתמש חדש נוצר כשחקן בלי סיסמה, ובפעם הבאה מתחבר לאותו חשבון', { skip }, async () => {
    const sub = `${PREFIX}-sub-new`;
    mockGoogle({ sub, email: `${PREFIX}_g1@Example.test`, emailVerified: true, name: 'שחקנית גוגל' });
    const created = await call('/auth/google', { body: { credential: 'fake.jwt.token', remember: true } });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'player');
    assert.equal(created.body.user.email, `${PREFIX}_g1@example.test`);
    assert.equal(created.body.user.has_password, false);
    assert.ok(created.cookie);

    const again = await call('/auth/google', { body: { credential: 'fake.jwt.token' } });
    assert.equal(again.status, 200);
    assert.equal(again.body.user.id, created.body.user.id);

    // לחשבון Google בלי סיסמה אי אפשר להיכנס עם סיסמה כלשהי
    const pw = await call('/auth/login', { body: { identifier: created.body.user.email, password: 'כל סיסמה שהיא כאן' } });
    assert.equal(pw.status, 401);
});

test('Google: אימייל לא מאומת נדחה, ואימייל של חשבון קיים לא מחובר אוטומטית', { skip }, async () => {
    mockGoogle({ sub: `${PREFIX}-sub-unverified`, email: `${PREFIX}_g2@example.test`, emailVerified: false, name: '' });
    const unverified = await call('/auth/google', { body: { credential: 'fake.jwt.token' } });
    assert.equal(unverified.status, 401);

    const details = newDetails();
    const local = await register(details);
    mockGoogle({ sub: `${PREFIX}-sub-existing`, email: details.email, emailVerified: true, name: '' });
    const conflict = await call('/auth/google', { body: { credential: 'fake.jwt.token' } });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.code, 'GOOGLE_LINK_REQUIRED');
    assert.equal((await userRow(details.username)).google_sub, null, 'לא חובר בלי הסכמה');

    // משתמש מחובר שמחבר את Google בעצמו: אחר כך אפשר להיכנס עם Google
    const linked = await call('/auth/google/link', { token: local.body.accessToken, body: { credential: 'fake.jwt.token' } });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.user.google_linked, true);
    const viaGoogle = await call('/auth/google', { body: { credential: 'fake.jwt.token' } });
    assert.equal(viaGoogle.status, 200);
    assert.equal(viaGoogle.body.user.username, details.username);
});

test('Google: טוקן שהאימות שלו נכשל נדחה', { skip }, async () => {
    googleVerifier.verify = async () => { throw new Error('Invalid token signature'); };
    const res = await call('/auth/google', { body: { credential: 'tampered.jwt.token' } });
    assert.equal(res.status, 401);
    assert.equal((await call('/auth/google', { body: {} })).status, 400);
});


// ---------------------------------------------------------------------
// איפוס סיסמה
// ---------------------------------------------------------------------
test('איפוס: אותה תשובה לאימייל רשום ולא רשום, והמייל בעברית עם קישור', { skip }, async () => {
    const details = newDetails();
    await register(details);
    const before = sentEmails.length;

    const unknown = await call('/auth/forgot-password', { body: { email: `${PREFIX}_nobody@example.test` } });
    const known = await call('/auth/forgot-password', { body: { email: details.email } });
    assert.equal(unknown.status, 200);
    assert.deepEqual(unknown.body, known.body);

    const message = await waitForEmail(before + 1);
    assert.equal(sentEmails.length, before + 1, 'נשלח מייל רק לכתובת הרשומה');
    assert.equal(message.to, details.email);
    assert.match(message.html, /dir="rtl"/);
    assert.match(message.html, /60 דקות/);
    assert.doesNotMatch(message.html, new RegExp(PASSWORD), 'הסיסמה לא נשלחת במייל');

    const bad = await call('/auth/forgot-password', { body: { email: 'not-an-email' } });
    assert.equal(bad.status, 400);
});

test('איפוס: קישור תקף מחליף סיסמה פעם אחת, מנתק חיבורים, וקישור שנוצל / פג / לא תקין נדחה', { skip }, async () => {
    const details = newDetails();
    const session = await register(details, true);

    // שני קישורים: רק האחרון תקף
    const start = sentEmails.length;
    await call('/auth/forgot-password', { body: { email: details.email } });
    const firstToken = tokenFromEmail(await waitForEmail(start + 1));
    const count = sentEmails.length;
    await call('/auth/forgot-password', { body: { email: details.email } });
    const token = tokenFromEmail(await waitForEmail(count + 1));
    assert.notEqual(firstToken, token);
    assert.equal((await call('/auth/reset-password/check', { body: { token: firstToken } })).body.state, 'used');

    const check = await call('/auth/reset-password/check', { body: { token } });
    assert.equal(check.body.valid, true);

    // הטוקן לא נשמר ב-DB, רק ה-hash שלו
    const [rows] = await db.query('SELECT token_hash FROM password_reset_tokens WHERE token_hash = ?', [token]);
    assert.equal(rows.length, 0);

    const weak = await call('/auth/reset-password', { body: { token, password: 'קצר', confirm_password: 'קצר' } });
    assert.equal(weak.status, 400);
    assert.equal(weak.body.field, 'password');
    const mismatch = await call('/auth/reset-password', { body: { token, password: 'סיסמה חדשה וארוכה 1', confirm_password: 'אחרת' } });
    assert.equal(mismatch.body.message, 'הסיסמאות אינן תואמות.');

    const fresh = 'ציפור לבנה על גג אדום 9';
    const done = await call('/auth/reset-password', { body: { token, password: fresh, confirm_password: fresh } });
    assert.equal(done.status, 200, done.body.message);

    // קישור שנוצל
    const reused = await call('/auth/reset-password', { body: { token, password: fresh, confirm_password: fresh } });
    assert.equal(reused.status, 400);
    assert.equal(reused.body.state, 'used');

    // החיבור הקודם והטוקן הישן נותקו, והסיסמה החדשה עובדת
    assert.equal((await call('/auth/refresh', { cookie: session.cookie })).body.code, 'revoked');
    assert.equal((await call('/auth/me', { method: 'GET', token: session.body.accessToken })).status, 401);
    assert.equal((await call('/auth/login', { body: { identifier: details.username, password: PASSWORD } })).status, 401);
    assert.equal((await call('/auth/login', { body: { identifier: details.username, password: fresh } })).status, 200);

    // קישור לא תקין
    assert.equal((await call('/auth/reset-password/check', { body: { token: 'x' } })).body.state, 'invalid');
    assert.equal((await call('/auth/reset-password/check', { body: { token: 'A'.repeat(43) } })).body.state, 'invalid');
});

test('איפוס: קישור שפג תוקפו נדחה', { skip }, async () => {
    const details = newDetails();
    await register(details);
    const count = sentEmails.length;
    await call('/auth/forgot-password', { body: { email: details.email } });
    const token = tokenFromEmail(await waitForEmail(count + 1));

    await db.query('UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE token_hash = SHA2(?, 256)', [token]);
    assert.equal((await call('/auth/reset-password/check', { body: { token } })).body.state, 'expired');
    const res = await call('/auth/reset-password', { body: { token, password: 'סיסמה חדשה וארוכה מאוד', confirm_password: 'סיסמה חדשה וארוכה מאוד' } });
    assert.equal(res.status, 400);
    assert.equal(res.body.state, 'expired');
    assert.equal((await call('/auth/login', { body: { identifier: details.username, password: PASSWORD } })).status, 200, 'הסיסמה הישנה נשארה');
});
