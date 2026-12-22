// שירות המייל (מול Resend מדומה: שום מייל לא נשלח) והגבלת קצב. לא צריך MySQL.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../app.js';
import db from '../config/db.js';
import { emailService } from '../services/email/emailService.js';
import { buildResetPasswordEmail } from '../services/email/resetPasswordEmail.js';

const realFetch = globalThis.fetch;
const realWarn = console.warn;
const savedEnv = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
const message = { to: 'someone@example.test', subject: 'איפוס', html: '<p>קישור-סודי</p>', text: 'קישור-סודי' };
let server, base;

const setEnv = (name, value) => { if (value === undefined) delete process.env[name]; else process.env[name] = value; };

before(() => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api/auth`;
});
beforeEach(() => { process.env.RESEND_API_KEY = 'test-key'; process.env.EMAIL_FROM = 'EscapeMaster <no-reply@example.test>'; });
after(async () => {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    setEnv('RESEND_API_KEY', savedEnv.key);
    setEnv('EMAIL_FROM', savedEnv.from);
    server.close();
    await db.end();
});

test('מייל: בלי הגדרות לא נשלח כלום, והאזהרה ביומן בלי תוכן המייל', async () => {
    delete process.env.RESEND_API_KEY;
    const warnings = [];
    console.warn = (...args) => warnings.push(args.join(' '));
    globalThis.fetch = async () => { throw new Error('לא אמור להישלח'); };
    try {
        assert.deepEqual(await emailService.send(message), { skipped: true });
    } finally { console.warn = realWarn; globalThis.fetch = realFetch; }
    assert.equal(warnings.length, 1);
    assert.doesNotMatch(warnings[0], /קישור-סודי|someone@/);
});

test('מייל: שליחה תקינה עם המפתח בכותרת', async () => {
    let sent;
    globalThis.fetch = async (url, options) => { sent = { url, ...options }; return new Response('{"id":"abc"}', { status: 200 }); };
    try { assert.deepEqual(await emailService.send(message), { id: 'abc' }); } finally { globalThis.fetch = realFetch; }
    assert.equal(sent.url, 'https://api.resend.com/emails');
    assert.equal(sent.headers.Authorization, 'Bearer test-key');
    assert.deepEqual(JSON.parse(sent.body).to, [message.to]);
});

test('מייל: שגיאת ספק ונפילת רשת נזרקות, בלי תוכן המייל או המפתח בהודעה', async () => {
    try {
        globalThis.fetch = async () => new Response('{"message":"domain not verified"}', { status: 403 });
        await assert.rejects(emailService.send(message), (err) => {
            assert.match(err.message, /403.*domain not verified/);
            assert.doesNotMatch(err.message, /קישור-סודי|test-key/);
            return true;
        });
        globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
        await assert.rejects(emailService.send(message), /fetch failed/);
    } finally { globalThis.fetch = realFetch; }
});

test('מייל האיפוס: שם עם HTML לא מוזרק לעמוד', () => {
    const { html } = buildResetPasswordEmail({ name: '<script>x</script>', link: 'https://a.test/?token=1&x="', logoUrl: 'https://a.test/l.png' });
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
});

test('הגבלת קצב: אחרי 10 בקשות "שכחתי סיסמה" מתקבל 429 בעברית, ונתיבים אחרים ממשיכים', async () => {
    const send = () => fetch(`${base}/forgot-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'לא-אימייל' })
    });
    for (let i = 0; i < 10; i++) assert.equal((await send()).status, 400);
    const blocked = await send();
    assert.equal(blocked.status, 429);
    assert.match((await blocked.json()).message, /יותר מדי בקשות/);
    assert.ok(blocked.headers.get('ratelimit'));

    const other = await fetch(`${base}/reset-password/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"token":""}' });
    assert.notEqual(other.status, 429);
});
