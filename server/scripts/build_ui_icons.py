# -*- coding: utf-8 -*-
"""
בונה את נכסי הממשק מקובצי המקור ב-design-sources/ אל server/public/assets/:
  ui-icons/<name>.png   — אייקונים (תיבת כלים, שמע, פח, רמז, טירה, כוכבים, גביע, כתר, ספר, יהלום...)
  props/<name>.png      — חפצי תפאורה לחדר הפנס (ארון, מדף ספרים, תיבה, נר, חלון, פנס, חבית, מגילה)
  backgrounds/<name>.jpg — רקעים (הלובי)

סוגי עיבוד:
  color   — איור צבעוני: הרקע (לבן / אפור בהיר) שמחובר לשוליים נמחק ב-flood fill, ולבן שבתוך האיור נשאר.
  checker — תמונה עם "שקיפות מזויפת" (משבצות לבן-אפור צרובות בתמונה): כל פיקסל ניטרלי בהיר נמחק,
            גם בתוך האיור (למשל זכוכית החלון), כי שם הוא באמת אמור להיות שקוף.
  gold    — אייקון קו שחור: השחור הופך לשקיפות, והצבע לגרדיאנט זהב מוברש.
  photo   — רקע: רק הקטנה ודחיסה ל-JPEG.
אפשר לחתוך קודם (crop) כשהפריט הוא חלק מדף של כמה איורים.

הרצה (מתיקיית השרת):  python scripts/build_ui_icons.py
דורש Pillow ו-numpy (כלי עבודה מקומי בלבד).
"""
import os
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.abspath(os.path.join(HERE, '..', '..', 'design-sources'))
OUT = os.path.abspath(os.path.join(HERE, '..', 'public', 'assets'))

# (מקור יחסית ל-design-sources, תיקיית יעד, שם, סוג, רוחב מקסימלי, אפשרויות)
ASSETS = [
    # --- אייקוני ממשק ---
    ('ui-icons/תיבה-סגורה.png', 'ui-icons', 'chest', 'color', 360, {}),
    ('ui-icons/תמונה-ממוסגרת.png', 'ui-icons', 'painting', 'color', 220, {}),
    ('ui-icons/מנעול.png', 'ui-icons', 'lock', 'color', 220, {}),
    ('ui-icons/מפה.png', 'ui-icons', 'map', 'color', 220, {}),
    ('ui-icons/רמז.png', 'ui-icons', 'hint', 'color', 160, {}),
    ('ui-icons/מגילה-גיליון.jpg', 'ui-icons', 'scroll', 'color', 200, {'crop': (395, 790, 705, 1225)}),
    ('ui-icons/פנס-תלוי.jpg', 'ui-icons', 'lantern', 'color', 200, {'crop': (0, 0, 345, 565)}),
    ('ui-icons/שעון-חול.jpg', 'ui-icons', 'hourglass', 'color', 160, {}),
    ('ui-icons/נר.jpg', 'ui-icons', 'candle', 'color', 160, {}),
    ('ui-icons/טירה.jpg', 'ui-icons', 'castle', 'color', 200, {}),
    ('ui-icons/כוכבים.jpg', 'ui-icons', 'stars', 'color', 160, {}),
    ('ui-icons/גביע.jpg', 'ui-icons', 'trophy', 'color', 240, {}),
    ('ui-icons/כתר.jpg', 'ui-icons', 'crown', 'color', 200, {}),
    ('ui-icons/מדריך.jpg', 'ui-icons', 'book', 'color', 200, {'thr': 185}),
    ('ui-icons/יהלום.jpg', 'ui-icons', 'diamond', 'color', 160, {}),
    ('ui-icons/נצנוצים.jpg', 'ui-icons', 'sparkles', 'color', 96, {}),
    ('ui-icons/דלוק.png', 'ui-icons', 'sound-on', 'gold', 128, {}),
    ('ui-icons/כבוי.jpg', 'ui-icons', 'sound-off', 'gold', 128, {}),
    ('ui-icons/פח.png', 'ui-icons', 'trash', 'gold', 96, {}),
    ('ui-icons/מיקרופון.png', 'ui-icons', 'mic', 'gold', 220, {}),
    # --- חפצי תפאורה לחדר הפנס ---
    ('props/ארון.jpg', 'props', 'cabinet', 'checker', 420, {}),
    ('props/מדף-ספרים.jpg', 'props', 'bookshelf', 'color', 480, {}),
    ('props/תיבה.jpg', 'props', 'chest', 'color', 420, {}),
    ('ui-icons/נר.jpg', 'props', 'candle', 'color', 260, {}),
    ('props/חלון.jpg', 'props', 'window', 'color', 420, {'thr': 185, 'clean': True, 'mirror_patch': (0, 600, 112, 726)}),   # כפתור Google Lens שנצרב בפינה: מוחלף בתמונת מראה של הפינה הנגדית
    ('ui-icons/פנס-תלוי.jpg', 'props', 'lantern', 'color', 300, {'crop': (0, 0, 345, 565)}),
    ('props/חבית.jpg', 'props', 'barrel', 'color', 420, {'thr': 105, 'sat': 22, 'clean': True, 'enclosed': (150, 22), 'cool': 90}),   # הצל האפור על הרצפה, גם בין הרגליים
    ('ui-icons/מגילה-גיליון.jpg', 'props', 'scroll', 'color', 320, {'crop': (395, 790, 705, 1225)}),
    # --- רקעים ---
    ('backgrounds/יער-ערפל.jpg', 'backgrounds', 'lobby-forest', 'photo', 1600, {}),
]

GOLD_TOP = np.array([250, 228, 168], np.float32)
GOLD_MID = np.array([223, 183, 108], np.float32)
GOLD_LOW = np.array([160, 112, 40], np.float32)


def neutral_light(rgb, threshold, sat=24):
    """פיקסל בהיר ובלי צבע (לבן או אפור): הרקע הנפוץ של קליפ-ארט. sat: כמה "צבע" מותר"""
    return (rgb.min(axis=2) > threshold) & ((rgb.max(axis=2) - rgb.min(axis=2)) < sat)


def flood_from_edges(mask):
    h, w = mask.shape
    seen = np.zeros_like(mask)
    q = deque([(y, x) for y in (0, h - 1) for x in range(w)] + [(y, x) for x in (0, w - 1) for y in range(h)])
    while q:
        y, x = q.popleft()
        if 0 <= y < h and 0 <= x < w and mask[y, x] and not seen[y, x]:
            seen[y, x] = True
            q.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
    return seen


def decontaminate(arr):
    """צבע של כל פיקסל שקוף-למחצה = ממוצע השכנים האטומים (בלי הילה בהירה)"""
    alpha = arr[..., 3]
    solid = (alpha >= 235).astype(np.float32)
    weight = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(np.float32)
    edge = (alpha > 0) & (alpha < 235) & (weight > 0)
    for c in range(3):
        layer = np.array(Image.fromarray((arr[..., c] * solid).clip(0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(3))).astype(np.float32)
        arr[..., c][edge] = layer[edge] / (weight[edge] / 255.0)
    return arr


def soften(arr):
    """קצה רך: מכווצים את המסכה בפיקסל ומטשטשים מעט"""
    a = Image.fromarray(arr[..., 3].astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    arr[..., 3] = np.minimum(arr[..., 3], np.array(a).astype(np.float32))
    return arr


def keep_main_parts(alpha, ratio=0.04):
    """מוחק "איים" קטנים (סימני מים, צל, שאריות): רכיב אטום שקטן מ-ratio מהגדול ביותר"""
    solid = alpha > 20
    h, w = solid.shape
    labels = np.zeros((h, w), np.int32)
    sizes = [0]
    for y0, x0 in zip(*np.nonzero(solid)):
        if labels[y0, x0]:
            continue
        sizes.append(0)
        lab = len(sizes) - 1
        q = deque([(y0, x0)])
        labels[y0, x0] = lab
        while q:
            y, x = q.popleft()
            sizes[lab] += 1
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not labels[ny, nx]:
                    labels[ny, nx] = lab
                    q.append((ny, nx))
    biggest = max(sizes)
    small = [i for i, n in enumerate(sizes) if i and n < biggest * ratio]
    alpha[np.isin(labels, small)] = 0
    return alpha


def build_color(im, checker=False, thr=222, clean=False, sat=24, enclosed=None, cool=None):
    arr = np.array(im.convert('RGBA')).astype(np.float32)
    rgb, alpha = arr[..., :3], arr[..., 3]
    if checker:
        bg = neutral_light(rgb, 185) | (alpha < 10)          # כל המשבצות, גם בתוך האיור
    else:
        bg = flood_from_edges(neutral_light(rgb, thr, sat) | (alpha < 10))
    if enclosed:                                             # גם אזורים בהירים-ניטרליים סגורים (למשל צל בין רגלי החבית)
        bg |= neutral_light(rgb, enclosed[0], enclosed[1])
    if cool:                                                 # צל "קר" (כחלחל-אפור) מתחת לחפץ עץ חם: כחול >= אדום, ובהיר
        bg |= (rgb[..., 2] >= rgb[..., 0] - 4) & (rgb.min(axis=2) > cool)
    arr[..., 3][bg] = 0
    if clean:
        arr[..., 3] = keep_main_parts(arr[..., 3])
    return decontaminate(soften(arr))


def build_gold(im):
    rgba = np.array(im.convert('RGBA')).astype(np.float32)
    lum = rgba[..., :3].mean(axis=2)
    alpha = ((255 - lum) / 255.0).clip(0, 1) ** 0.8 * rgba[..., 3]
    alpha[alpha < 12] = 0
    h = rgba.shape[0]
    t = np.linspace(0, 1, h)[:, None]
    top = np.where(t < 0.5, 1 - t * 2, 0)
    low = np.where(t >= 0.5, (t - 0.5) * 2, 0)
    mid = 1 - top - low
    gold = top[..., None] * GOLD_TOP + mid[..., None] * GOLD_MID + low[..., None] * GOLD_LOW
    out = np.zeros_like(rgba)
    out[..., :3] = np.broadcast_to(gold, rgba[..., :3].shape)
    out[..., 3] = alpha
    return out


def finish_png(arr, path, width):
    out = Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')
    bbox = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    pad = 4
    out = out.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(out.width, bbox[2] + pad), min(out.height, bbox[3] + pad)))
    if out.width > width:
        out = out.resize((width, round(out.height * width / out.width)), Image.LANCZOS)
    out.save(path, optimize=True)
    return out.size


if __name__ == '__main__':
    for src, folder, name, kind, width, opts in ASSETS:
        os.makedirs(os.path.join(OUT, folder), exist_ok=True)
        im = Image.open(os.path.join(SRC, src))
        if 'mirror_patch' in opts:               # מחליפים אזור פגום בתמונת המראה של הצד השני (לאיור סימטרי)
            im = im.convert('RGB')
            x0, y0, x1, y1 = opts['mirror_patch']
            w = im.width
            im.paste(im.crop((w - x1, y0, w - x0, y1)).transpose(Image.FLIP_LEFT_RIGHT), (x0, y0))
        if 'erase' in opts:                      # צובעים בלבן אזור עם סימן מים / לוגו, כדי שיימחק עם הרקע
            im = im.convert('RGB')
            im.paste((255, 255, 255), opts['erase'])
        if 'crop' in opts:
            im = im.crop(opts['crop'])
        if kind == 'photo':
            im = im.convert('RGB')
            if im.width > width:
                im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
            path = os.path.join(OUT, folder, f'{name}.jpg')
            im.save(path, quality=84, optimize=True, progressive=True)
            print(folder, name, kind, im.size)
            continue
        arr = build_gold(im) if kind == 'gold' else build_color(
            im, checker=(kind == 'checker'), thr=opts.get('thr', 222), clean=opts.get('clean', False), sat=opts.get('sat', 24), enclosed=opts.get('enclosed'), cool=opts.get('cool'))
        print(folder, name, kind, finish_png(arr, os.path.join(OUT, folder, f'{name}.png'), width))
