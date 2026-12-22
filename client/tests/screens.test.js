// בדיקות מסכים: מציירים את הקומפוננטות האמיתיות ל-HTML ובודקים מה השחקנית רואה בפתיחה.
// לחיצות, מובייל ו-RTL חזותי נבדקים בדפדפן (docs/STATUS_AND_QUESTIONS.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { startVite } from './helpers.js';

const h = React.createElement;
let vite, withGoogle;
before(async () => {
    // כתובת האתר נקראת בטעינת כפתור השיתוף
    globalThis.window = { location: { origin: 'https://site.test' }, addEventListener() {} };
    vite = await startVite({ VITE_GOOGLE_CLIENT_ID: '' });
    withGoogle = await startVite({ VITE_GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com' });
});
after(async () => {
    delete globalThis.window; await vite.close(); await withGoogle.close(); });

const render = async (path, { props = {}, user = null, loading = false, url = '/', server = vite } = {}) => {
    const { AuthContext } = await server.ssrLoadModule('/src/context/auth.js');
    const { StaticRouter } = await server.ssrLoadModule('react-router-dom');
    const Component = (await server.ssrLoadModule(path)).default;
    const value = { user, loading, authenticate() {}, logout() {}, updateUser() {}, updatePoints() {} };
    // React מוסיף <!-- --> בין קטעי טקסט צמודים
    return renderToString(h(StaticRouter, { location: url }, h(AuthContext.Provider, { value }, h(Component, props)))).replaceAll('<!-- -->', '');
};

test('התחברות: "זכור אותי" לא מסומן, יש קישור לשחזור סיסמה', async () => {
    const html = await render('/src/pages/Login/Login.jsx');
    const checkbox = html.match(/<input type="checkbox"[^>]*>/)[0];
    assert.doesNotMatch(checkbox, /checked/);
    assert.match(html, /זכור אותי/);
    assert.match(html, /href="\/forgot-password"/);
});

test('התחברות: בזמן בדיקת חיבור שמור לא מוצג טופס', async () => {
    const html = await render('/src/pages/Login/Login.jsx', { loading: true });
    assert.doesNotMatch(html, /<form/);
    assert.match(html, /role="status"/);
});

test('Google: הכפתור מוצג רק כשיש Client ID', async () => {
    const path = '/src/components/GoogleButton/GoogleButton.jsx';
    assert.equal(await render(path, { props: { onCredential() {} } }), '');
    assert.notEqual(await render(path, { props: { onCredential() {} }, server: withGoogle }), '');
});

test('הרשמה: כל השדות, ושתי הסיסמאות מוסתרות', async () => {
    const html = await render('/src/pages/Register/Register.jsx');
    for (const label of ['שם מלא', 'שם משתמש', 'אימייל', 'טלפון', 'אימות סיסמה']) assert.match(html, new RegExp(label));
    assert.equal(html.match(/type="password"/g).length, 2);
});

test('איפוס סיסמה: בלי טוקן מוצג "הקישור לא תקין", ועם טוקן מצב בדיקה בלי להציג אותו', async () => {
    const path = '/src/pages/ResetPassword/ResetPassword.jsx';
    assert.match(await render(path, { url: '/reset-password' }), /הקישור לא תקין/);
    const checking = await render(path, { url: '/reset-password?token=secret-token-value' });
    assert.match(checking, /בודקים את הקישור/);
    assert.doesNotMatch(checking, /secret-token-value/);
});

test('חדר שלא נטען: הודעה, "נסו שוב" וקישור חזרה', async () => {
    const html = await render('/src/components/PageError/PageError.jsx', {
        props: { message: 'לא נטען', backTo: '/developer', backText: 'חזרה לסטודיו', onRetry() {} }
    });
    assert.match(html, /role="alert"/);
    assert.match(html, /נסו שוב/);
    assert.match(html, /href="\/developer"/);
});

test('סיום חדר: הניקוד, השלבים ו"שיא חדש"', async () => {
    const html = await render('/src/components/RoomComplete/RoomComplete.jsx', {
        user: { username: 'noa' },
        props: {
            roomTitle: 'חדר בדיקה', bestTotal: 14, maxTotal: 14, onLobby() {}, onImprove() {},
            stages: [{ stage: 1, bestScore: 7, maxScore: 7, newRecord: true }, { stage: 2, bestScore: 7, maxScore: 7, newRecord: false }]
        }
    });
    assert.match(html, /החדר פוצח/);
    assert.match(html, /100%/);
    assert.equal(html.match(/שיא חדש/g).length, 1);
});
