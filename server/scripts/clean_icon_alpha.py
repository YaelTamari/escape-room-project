"""
ניקוי שקיפות לאייקוני הממשק (ui-icons).

מה הסקריפט עושה לכל קובץ:
1. רקע אטום (לבן או שחור) שמחובר לשולי התמונה -> נמחק ב-flood fill.
2. "הילה": פיקסלים חצי-שקופים בקצה שנשאר להם צבע של הרקע הישן (לבן/שחור)
   מקבלים את הצבע של השכנים האטומים הקרובים (Color decontamination).
3. פיקסלים כמעט שקופים (alpha < 12) הופכים לשקופים לגמרי.

לפני השינוי נשמר עותק מקורי ב-design-sources/ui-icons/originals/ (פעם אחת).

הרצה (מתיקיית server):
    python scripts/clean_icon_alpha.py chest castle candle ...
בלי שמות - מטפל ברשימת ברירת המחדל.
"""
import os
import shutil
import sys
from collections import deque

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS_DIR = os.path.join(HERE, '..', 'public', 'assets', 'ui-icons')
ORIGINALS_DIR = os.path.join(HERE, '..', '..', 'design-sources', 'ui-icons', 'originals')

DEFAULT_ICONS = [
    'chest', 'castle', 'candle', 'book', 'painting', 'mic', 'map', 'magnifyingGlass',
    'lock', 'lantern1', 'InkAndQuill', 'hourglass', 'trophy', 'trash', 'stars',
    'sparkles', 'sound-on', 'sound-off', 'scroll', 'wand', 'crown2', 'diamond', 'hint',
]


def is_background(p, tol):
    r, g, b, a = p
    if a < 12:
        return True
    near_white = min(r, g, b) >= 255 - tol and max(r, g, b) - min(r, g, b) < 18
    near_black = max(r, g, b) <= tol
    return near_white or near_black


def flood_background(img, tol=22):
    """מוחק רק רקע אטום שמחובר לשוליים, כדי לא לפגוע בלבן/שחור שבתוך הציור."""
    w, h = img.size
    px = img.load()
    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    removed = 0
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        if not is_background(px[x, y], tol):
            continue
        if px[x, y][3] != 0:
            removed += 1
        px[x, y] = (0, 0, 0, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                q.append((nx, ny))
    return removed


def decontaminate(img, radius=2):
    """צביעת קצוות חצי-שקופים בצבע של השכנים האטומים, כדי שלא תהיה הילה לבנה/שחורה."""
    w, h = img.size
    src = img.copy().load()
    px = img.load()
    fixed = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            if a == 0 or a >= 250:
                continue
            if a < 12:
                px[x, y] = (0, 0, 0, 0)
                continue
            sr = sg = sb = n = 0
            for dy in range(-radius, radius + 1):
                for dx in range(-radius, radius + 1):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h:
                        p = src[nx, ny]
                        if p[3] >= 250:
                            sr += p[0]; sg += p[1]; sb += p[2]; n += 1
            if n:
                px[x, y] = (sr // n, sg // n, sb // n, a)
                fixed += 1
    return fixed


def main(names):
    os.makedirs(ORIGINALS_DIR, exist_ok=True)
    for name in names:
        path = os.path.join(ICONS_DIR, name + '.png')
        if not os.path.exists(path):
            print('חסר:', name)
            continue
        backup = os.path.join(ORIGINALS_DIR, name + '.png')
        if not os.path.exists(backup):
            shutil.copy2(path, backup)
        img = Image.open(backup).convert('RGBA')
        w, h = img.size
        corners = [img.getpixel(c) for c in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))]
        # flood fill רק כשיש רקע אטום בפינות. אחרת הוא היה "זולג" דרך השקיפות
        # ומוחק קווי מתאר שחורים (כמו קרני הנורה).
        removed = flood_background(img) if any(c[3] > 200 for c in corners) else 0
        fixed = decontaminate(img)
        bbox = img.getchannel('A').getbbox()
        if bbox:
            img = img.crop(bbox)
        img.save(path, optimize=True)
        print(f'{name}: רקע שנמחק={removed}, קצוות שתוקנו={fixed}, גודל={img.size}')


def build_from_source(src, name, width):
    """בונה אייקון חדש ממקור עם רקע אטום (למשל תיבה פתוחה על לבן): flood fill, ניקוי קצוות, חיתוך והקטנה."""
    img = Image.open(src).convert('RGBA')
    removed = flood_background(img, tol=26)
    fixed = decontaminate(img)
    img = img.crop(img.getchannel('A').getbbox())
    if img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.save(os.path.join(ICONS_DIR, name + '.png'), optimize=True)
    print(f'{name}: נבנה מ-{os.path.basename(src)}, רקע שנמחק={removed}, קצוות שתוקנו={fixed}, גודל={img.size}')


if __name__ == '__main__':
    # מצב בנייה ממקור:  python scripts/clean_icon_alpha.py --from <קובץ מקור> <שם> [רוחב]
    if len(sys.argv) >= 4 and sys.argv[1] == '--from':
        build_from_source(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 360)
    else:
        main(sys.argv[1:] or DEFAULT_ICONS)
