"""
בונה את אייקוני האפליקציה (PWA / favicon) ואת תמונת השיתוף (Open Graph) לתיקייה client/public.

מקורות: התיבה הסגורה (ui-icons/chest.png) ורקע היער (backgrounds/lobby-forest.jpg).
תוצרים:
    client/public/icons/icon-192.png, icon-512.png    - אייקון רגיל: תיבה על כחול-לילה עם טבעת זהב
    client/public/icons/maskable-512.png               - אייקון "ניתן לחיתוך" (Android): רקע מלא, התיבה באזור הבטוח
    client/public/icons/apple-touch-icon.png           - 180px למסך הבית באייפון
    client/public/favicon.png                          - 48px ללשונית הדפדפן
    client/public/og-image.jpg                         - 1200x630 לתצוגה מקדימה בוואטסאפ / פייסבוק

הרצה (מתיקיית server):  python scripts/build_app_icons.py
"""
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
CHEST = os.path.join(ROOT, 'server', 'public', 'assets', 'ui-icons', 'chest.png')
FOREST = os.path.join(ROOT, 'server', 'public', 'assets', 'backgrounds', 'lobby-forest.jpg')
PUBLIC = os.path.join(ROOT, 'client', 'public')
ICONS = os.path.join(PUBLIC, 'icons')

NAVY = (7, 11, 20)
NAVY_LIGHT = (22, 34, 64)
GOLD = (223, 183, 108)
GOLD_LIGHT = (246, 221, 155)
FONTS = 'C:/Windows/Fonts'


def radial_navy(size):
    """רקע כחול-לילה עם "אור" רך במרכז."""
    img = Image.new('RGB', (size, size), NAVY)
    glow = Image.new('L', (size, size), 0)
    ImageDraw.Draw(glow).ellipse((size * 0.12, size * 0.12, size * 0.88, size * 0.88), fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.16))
    img.paste(Image.new('RGB', (size, size), NAVY_LIGHT), (0, 0), glow)
    return img.convert('RGBA')


def paste_chest(base, box_ratio, y_shift=0.03):
    """מדביק את התיבה במרכז, ברוחב box_ratio מהאייקון, עם הילת זהב רכה מאחוריה."""
    size = base.width
    chest = Image.open(CHEST).convert('RGBA')
    w = int(size * box_ratio)
    chest = chest.resize((w, round(chest.height * w / chest.width)), Image.LANCZOS)
    x = (size - chest.width) // 2
    y = (size - chest.height) // 2 + int(size * y_shift)
    halo = Image.new('RGBA', base.size, (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse((x, y, x + chest.width, y + chest.height), fill=GOLD + (110,))
    halo = halo.filter(ImageFilter.GaussianBlur(size * 0.07))
    base.alpha_composite(halo)
    base.alpha_composite(chest, (x, y))
    return base


def gold_ring(base, inset, width):
    d = ImageDraw.Draw(base)
    s = base.width
    d.rounded_rectangle((inset, inset, s - inset, s - inset), radius=s * 0.2, outline=GOLD, width=width)
    return base


def build_icon(size, maskable=False):
    base = radial_navy(size)
    if maskable:
        # באנדרואיד המערכת חותכת לעיגול / ריבוע מעוגל. "האזור הבטוח" הוא 80% האמצעיים
        return paste_chest(base, 0.56)
    base = paste_chest(base, 0.7)
    return gold_ring(base, max(2, size // 40), max(2, size // 48))


def hebrew(text):
    """ל-Pillow בלי libraqm אין כיוון RTL. בעברית בלי ניקוד מספיק להפוך את סדר האותיות."""
    return text[::-1]


def build_og():
    w, h = 1200, 630
    forest = Image.open(FOREST).convert('RGB')
    scale = max(w / forest.width, h / forest.height)
    forest = forest.resize((round(forest.width * scale), round(forest.height * scale)), Image.LANCZOS)
    left, top = (forest.width - w) // 2, int((forest.height - h) * 0.3)
    img = forest.crop((left, top, left + w, top + h)).convert('RGBA')
    img.alpha_composite(Image.new('RGBA', (w, h), NAVY + (190,)))

    chest = Image.open(CHEST).convert('RGBA')
    cw = 330
    chest = chest.resize((cw, round(chest.height * cw / chest.width)), Image.LANCZOS)
    cx, cy = 70, (h - chest.height) // 2
    halo = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse((cx - 30, cy - 30, cx + cw + 30, cy + chest.height + 30), fill=GOLD + (90,))
    img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(50)))
    img.alpha_composite(chest, (cx, cy))

    d = ImageDraw.Draw(img)
    title = ImageFont.truetype(os.path.join(FONTS, 'georgiab.ttf'), 92)
    sub = ImageFont.truetype(os.path.join(FONTS, 'FRANKB.TTF'), 50)
    right = w - 80
    for text, font, y, color in (
        ('EscapeMaster', title, 200, GOLD_LIGHT),
        (hebrew('חדרי בריחה מקוונים'), sub, 330, GOLD),
        (hebrew('פתרו חידות ופתחו את השער'), sub, 400, (230, 220, 200)),
    ):
        tw = d.textlength(text, font=font)
        d.text((right - tw + 2, y + 3), text, font=font, fill=(0, 0, 0))
        d.text((right - tw, y), text, font=font, fill=color)
    d.line((right - 520, 310, right, 310), fill=GOLD, width=2)
    d.rectangle((10, 10, w - 11, h - 11), outline=GOLD, width=3)
    img.convert('RGB').save(os.path.join(PUBLIC, 'og-image.jpg'), quality=86, optimize=True, progressive=True)


def main():
    os.makedirs(ICONS, exist_ok=True)
    build_icon(192).save(os.path.join(ICONS, 'icon-192.png'), optimize=True)
    build_icon(512).save(os.path.join(ICONS, 'icon-512.png'), optimize=True)
    build_icon(512, maskable=True).save(os.path.join(ICONS, 'maskable-512.png'), optimize=True)
    # באייפון אין שקיפות במסך הבית, ולכן שומרים בלי ערוץ אלפא
    build_icon(180).convert('RGB').save(os.path.join(ICONS, 'apple-touch-icon.png'), optimize=True)
    build_icon(48).save(os.path.join(PUBLIC, 'favicon.png'), optimize=True)
    build_og()
    print('נבנו: icons/icon-192, icon-512, maskable-512, apple-touch-icon, favicon.png, og-image.jpg')


if __name__ == '__main__':
    main()
