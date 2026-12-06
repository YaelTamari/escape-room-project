# -*- coding: utf-8 -*-
"""
חילוץ נכסי המפה מהתמונות שסופקו (שלב 12ג+12ד, סבב תיקונים).

1. רקעי מפה: 11.jpg, 22.jpg, 33.jpg  ->  public/assets/maps/{parchment,ocean,world}.jpg
   (מ-33.jpg חותכים 6% מלמטה כדי להסיר את ההגה והמגילה שבתחתית, וגם את מסגרת המשבצות הדקה בצדדים)
2. אייקונים: 1.jpg ו-3.jpg (דפי איורים על רקע לבן)  ->  public/assets/map-icons/<name>.png עם רקע שקוף
3. X אדום-חלודה נקי, מצויר כאן בקוד  ->  public/assets/map-icons/x.png
5. אייקון הפנס (12ז): פנס.png  ->  public/assets/map-icons/flashlight.png (אותו ניקוי כמו המנעול, ברוחב 256)
4. המנעול המעוטר לתקריב (ליטושי 12ג-12ה): מנעול.png  ->  public/assets/map-icons/lock-closeup.png
   (חיתוך לגבולות המנעול, וניקוי "הילה" בהירה בשולי השקיפות, כדי שייראה נקי על רקע כהה)

קובצי המקור נמצאים ב-design-sources/ בתיקיית הפרויקט.

איך הרקע הופך לשקוף בלי "למחוק" פרטים בהירים (מפרשים, זכוכית):
  לא מוחקים כל פיקסל לבן, אלא רק את הלבן שמחובר לשולי החיתוך (flood fill מהשוליים).
  לבן שבתוך האיור (מפרש, זכוכית) לא מחובר לשוליים, ולכן נשאר אטום.
  אחר כך מרככים את הקצה בפיקסל אחד, וחותכים לגבולות האיור.

הרצה (מתיקיית השרת):  python scripts/extract_map_assets.py   (או עם --lock: רק המנעול לתקריב)
דורש Pillow ו-numpy (כלי עבודה מקומי בלבד, לא תלות של האתר).
"""
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', 'design-sources'))   # התמונות המקוריות
OUT_MAPS = os.path.join(HERE, '..', 'public', 'assets', 'maps')
OUT_ICONS = os.path.join(HERE, '..', 'public', 'assets', 'map-icons')

# (קובץ, שם, תיבת חיתוך x0, y0, x1, y1) — התיבות סביב כל איור בדף, עם מרווח לבן מסביב
ICONS = [
    ('3.jpg', 'ship',       (30, 4, 234, 172)),
    ('3.jpg', 'compass',    (236, 14, 364, 170)),
    ('3.jpg', 'rolledMap',  (372, 24, 584, 164)),
    ('3.jpg', 'lantern',    (590, 4, 686, 182)),
    ('3.jpg', 'wheel',      (36, 176, 186, 322)),
    ('3.jpg', 'anchor',     (214, 174, 336, 322)),
    ('3.jpg', 'telescope',  (522, 194, 704, 314)),
    ('3.jpg', 'bottle',     (38, 326, 206, 466)),
    ('3.jpg', 'lighthouse', (196, 314, 364, 470)),
    ('3.jpg', 'oars',       (524, 318, 684, 472)),
    ('1.jpg', 'chest',      (428, 56, 580, 190)),
    ('1.jpg', 'rope',       (420, 304, 584, 460)),
    ('1.jpg', 'inkwell',    (42, 414, 162, 580)),
    ('1.jpg', 'scroll',     (186, 428, 396, 602)),
    ('1.jpg', 'key',        (400, 434, 574, 572)),
    ('1.jpg', 'seal',       (28, 592, 172, 730)),
    ('1.jpg', 'quill',      (168, 610, 402, 732)),
    ('1.jpg', 'coinBag',    (404, 558, 566, 738)),
]

# מה נחשב "רקע לבן": בהיר מאוד ובלי צבע (גם צל אפור בהיר מתחת לאיור נכלל)
WHITE_MIN = 226
WHITE_CHROMA = 22


def background_mask(rgb):
    """True לפיקסלים של הרקע: לבנים, ומחוברים לשולי החיתוך."""
    arr = np.asarray(rgb, dtype=np.int16)
    mn = arr.min(axis=2)
    mx = arr.max(axis=2)
    whiteish = (mn >= WHITE_MIN) & ((mx - mn) <= WHITE_CHROMA)
    h, w = whiteish.shape
    bg = np.zeros_like(whiteish)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if whiteish[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if whiteish[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and whiteish[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    return bg


def components(mask):
    """תיוג רכיבים מחוברים (4 שכנים) במסכה בוליאנית. מחזיר רשימה של רשימות קואורדינטות"""
    h, w = mask.shape
    seen = np.zeros_like(mask)
    out = []
    for y0 in range(h):
        for x0 in range(w):
            if mask[y0, x0] and not seen[y0, x0]:
                seen[y0, x0] = True
                comp, q = [], deque([(y0, x0)])
                while q:
                    y, x = q.popleft(); comp.append((y, x))
                    for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True; q.append((ny, nx))
                out.append(comp)
    return out


def clean_mask(rgb, bg):
    """
    1. "חורים": שטחים לבנים טהורים שסגורים בתוך האיור (מרכז החבל, הלולאה של העששית) הם רקע.
       הסף מחמיר (לבן כמעט מושלם ובלי גוון), כדי שמפרשים בצבע שמנת וזכוכית ירקרקה יישארו.
    2. שאריות: חתיכות קטנות של איורים שכנים שנכנסו לתיבה נמחקות, ונשאר רק האיור הראשי.
    """
    arr = np.asarray(rgb, dtype=np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    pure_white = (mn >= 240) & ((mx - mn) <= 12) & ~bg
    for comp in components(pure_white):
        if len(comp) >= 120:
            ys, xs = zip(*comp)
            bg[list(ys), list(xs)] = True
    fg = ~bg
    parts = components(fg)
    if parts:
        biggest = max(len(c) for c in parts)
        for comp in parts:
            if len(comp) < biggest * 0.3:
                ys, xs = zip(*comp)
                bg[list(ys), list(xs)] = True
    return bg


def extract_icon(src, name, box):
    crop = Image.open(os.path.join(ROOT, src)).convert('RGB').crop(box)
    bg = clean_mask(crop, background_mask(crop))
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8), 'L')
    # ריכוך הקצה: מכווצים בפיקסל (כדי להוריד הילה לבנה) ומטשטשים מעט
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    out = crop.convert('RGBA')
    out.putalpha(alpha)
    bbox = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    if bbox:
        out = out.crop(bbox)
    # ריבוע שקוף סביב האיור, כדי שכל האייקונים "יושבים" אותו דבר על המפה
    side = max(out.size) + 8
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    square.paste(out, ((side - out.width) // 2, (side - out.height) // 2), out)
    square.save(os.path.join(OUT_ICONS, f'{name}.png'), optimize=True)
    return square.size


def draw_x(size=300):
    """X אדום-חלודה: שתי משיכות מכחול עבות שמתחדדות בקצוות, עם גרעיניות עדינה"""
    s = 4  # ציור בגודל פי 4 והקטנה = קצוות חלקים
    big = Image.new('RGBA', (size * s, size * s), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    W = size * s

    def stroke(p0, p1):
        steps = 90
        for i in range(steps + 1):
            t = i / steps
            x = p0[0] + (p1[0] - p0[0]) * t
            y = p0[1] + (p1[1] - p0[1]) * t + np.sin(t * 3.1) * W * 0.012
            r = W * (0.028 + 0.042 * np.sin(np.pi * min(1, t * 1.15)))   # עבה באמצע, דק בקצוות
            d.ellipse((x - r, y - r, x + r, y + r), fill=(146, 44, 24, 236))

    stroke((W * 0.18, W * 0.16), (W * 0.84, W * 0.84))
    stroke((W * 0.83, W * 0.15), (W * 0.17, W * 0.86))
    img = big.resize((size, size), Image.LANCZOS)
    # גרעיניות: שינוי קטן ואקראי בבהירות, כמו צבע על קלף
    rng = np.random.default_rng(7)
    arr = np.asarray(img).astype(np.int16)
    noise = rng.integers(-18, 18, size=arr.shape[:2])
    for c in range(3):
        arr[..., c] = np.clip(arr[..., c] + noise, 0, 255)
    Image.fromarray(arr.astype(np.uint8), 'RGBA').save(os.path.join(OUT_ICONS, 'x.png'), optimize=True)


def export_maps():
    jobs = [('11.jpg', 'parchment', (0, 0, 0, 0)), ('22.jpg', 'ocean', (0, 0, 0, 0)),
            # 33.jpg: 6% מלמטה (ההגה והמגילה), ו-1.5% מכל צד אחר (מסגרת המשבצות)
            ('33.jpg', 'world', (0.015, 0.015, 0.015, 0.06))]
    for src, name, (l, t, r, b) in jobs:
        im = Image.open(os.path.join(ROOT, src)).convert('RGB')
        w, h = im.size
        im = im.crop((round(w * l), round(h * t), round(w * (1 - r)), round(h * (1 - b))))
        im.save(os.path.join(OUT_MAPS, f'{name}.jpg'), quality=90, optimize=True)
        print('map', name, im.size)


def export_lock_closeup(src='מנעול.png', name='lock-closeup', width=520):
    """
    המנעול לתקריב: PNG עם שקיפות. אם יש לו רקע שחור (גרסת jpg), הוא נמחק לפי flood fill מהשוליים.
    בשולי השקיפות נשאר לפעמים צבע הרקע המקורי (לבן), שנראה כהילה בהירה על רקע כהה,
    ולכן הצבע של כל פיקסל שקוף-למחצה מוחלף בצבע הממוצע של הפיקסלים האטומים הקרובים אליו.
    """
    im = Image.open(os.path.join(ROOT, src)).convert('RGBA')
    arr = np.array(im).astype(np.float32)
    alpha = arr[..., 3]
    if alpha.min() == 255:                               # אין שקיפות: מוחקים רקע שחור שמחובר לשוליים
        dark = arr[..., :3].max(axis=2) < 40
        seen = np.zeros(dark.shape, bool)
        h, w = dark.shape
        q = deque([(y, x) for y in (0, h - 1) for x in range(w)] + [(y, x) for x in (0, w - 1) for y in range(h)])
        while q:
            y, x = q.popleft()
            if 0 <= y < h and 0 <= x < w and dark[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
        alpha[seen] = 0
    solid = (alpha >= 235).astype(np.float32)
    rgb = arr[..., :3]
    # טשטוש משוקלל של הצבע האטום בלבד (ממוצע שכנים אטומים ברדיוס 4)
    weight = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(4))).astype(np.float32)
    spread = np.stack([np.array(Image.fromarray((rgb[..., c] * solid).clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(4))).astype(np.float32) for c in range(3)], axis=2)
    edge = (alpha > 0) & (alpha < 235) & (weight > 0)
    rgb[edge] = spread[edge] / (weight[edge][:, None] / 255.0)
    arr[..., :3] = rgb.clip(0, 255)
    arr[..., 3] = alpha
    out = Image.fromarray(arr.astype(np.uint8), 'RGBA')
    bbox = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    pad = 6
    out = out.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(out.width, bbox[2] + pad), min(out.height, bbox[3] + pad)))
    if out.width > width:
        out = out.resize((width, round(out.height * width / out.width)), Image.LANCZOS)
    out.save(os.path.join(OUT_ICONS, f'{name}.png'), optimize=True)
    return out.size


if __name__ == '__main__':
    os.makedirs(OUT_MAPS, exist_ok=True)
    os.makedirs(OUT_ICONS, exist_ok=True)
    # --lock: רק המנעול לתקריב · --flashlight: רק אייקון הפנס (בלי לייצר מחדש את המפות והאייקונים)
    if '--lock' in sys.argv:
        print('lock closeup', export_lock_closeup())
        sys.exit(0)
    if '--flashlight' in sys.argv:
        print('flashlight', export_lock_closeup('פנס.png', 'flashlight', 256))
        sys.exit(0)
    export_maps()
    for src, name, box in ICONS:
        print('icon', name, extract_icon(src, name, box))
    draw_x()
    print('icon x')
    print('lock closeup', export_lock_closeup())
    print('flashlight', export_lock_closeup('פנס.png', 'flashlight', 256))
    sys.exit(0)
