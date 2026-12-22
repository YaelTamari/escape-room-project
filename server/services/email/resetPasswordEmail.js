// =====================================================================
// מייל איפוס סיסמה: עברית, RTL, בעיצוב המשחק (כחול-לילה וזהב).
// מיילים לא תומכים ב-CSS חיצוני, ולכן כאן (ורק כאן) העיצוב בתוך התגיות. זה לא קוד React.
// =====================================================================

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

export const buildResetPasswordEmail = ({ name, link, logoUrl, minutes = 60 }) => {
    const safeName = escapeHtml(name || 'חוקר/ת');
    const safeLink = escapeHtml(link);
    const subject = 'איפוס הסיסמה שלך ב-EscapeMaster';

    const html = `<!doctype html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#0b0f19;font-family:Arial,'Segoe UI',sans-serif;direction:rtl;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0f19;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#121a2e;border:1px solid #6b5426;border-radius:16px;">
        <tr><td align="center" style="padding:28px 24px 8px;">
          <img src="${escapeHtml(logoUrl)}" width="96" height="96" alt="EscapeMaster" style="display:block;border:0;">
        </td></tr>
        <tr><td align="center" style="padding:4px 24px 0;color:#f3d892;font-size:24px;font-weight:bold;">איפוס סיסמה</td></tr>
        <tr><td style="padding:18px 28px 0;color:#dfe5f2;font-size:16px;line-height:1.7;text-align:right;">
          שלום ${safeName},<br>
          קיבלנו בקשה לאפס את הסיסמה של החשבון שלך ב-EscapeMaster. כדי לבחור סיסמה חדשה, לחצו על הכפתור:
        </td></tr>
        <tr><td align="center" style="padding:26px 24px;">
          <a href="${safeLink}" style="display:inline-block;padding:14px 34px;border-radius:999px;background:#d6aa4a;color:#2a1a05;font-size:18px;font-weight:bold;text-decoration:none;">בחירת סיסמה חדשה</a>
        </td></tr>
        <tr><td style="padding:0 28px;color:#aab4c8;font-size:14px;line-height:1.7;text-align:right;">
          ⏳ הקישור תקף ל-${minutes} דקות, ואפשר להשתמש בו פעם אחת בלבד.<br>
          לא ביקשתם לאפס סיסמה? אפשר פשוט להתעלם מהמייל. הסיסמה שלכם לא תשתנה.
        </td></tr>
        <tr><td style="padding:18px 28px 26px;color:#7d889e;font-size:12px;line-height:1.6;text-align:right;word-break:break-all;">
          אם הכפתור לא עובד, העתיקו את הכתובת הזו לדפדפן:<br><span dir="ltr">${safeLink}</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const text = [
        `שלום ${name || ''},`,
        'קיבלנו בקשה לאפס את הסיסמה שלך ב-EscapeMaster.',
        `לבחירת סיסמה חדשה (תקף ל-${minutes} דקות, לשימוש אחד): ${link}`,
        'לא ביקשתם? אפשר להתעלם מהמייל. הסיסמה לא תשתנה.'
    ].join('\n');

    return { subject, html, text };
};
