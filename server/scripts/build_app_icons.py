"""
בונה את אייקוני האפליקציה (PWA / favicon) לתיקייה client/public, ואת תמונת השיתוף (Open Graph).

המקור היחיד לכל האייקונים: הלוגו המקורי design-sources/brand/איקון-ראשי.png (עותק של איקון.png).
אין ציור מחדש ואין גרסה מפושטת: כל גודל, גם 16 ו-32, הוא הקטנה של אותו קובץ.
תוצרים:
    client/public/icons/icon-192.png, icon-512.png    - הלוגו, רקע שקוף
    client/public/icons/maskable-512.png               - הלוגו על רקע מלא #0b0f19, באזור הבטוח (אנדרואיד חותך לעיגול)
    client/public/icons/apple-touch-icon.png           - 180px, רקע מלא (באייפון אין שקיפות)
    client/public/favicon.png, favicon.ico             - 48px / 16, 32, 48
    client/src/assets/brand/emblem.webp                - 320px, למסך ההתעוררות ולכרטיס ההתקנה
    client/public/og-image.jpg                         - 1200x630 לשיתוף, רק עם --og

הרצה (מתיקיית server):  python scripts/build_app_icons.py [--og]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
CHEST = os.path.join(ROOT, 'server', 'public', 'assets', 'ui-icons', 'chest.png')
FOREST = os.path.join(ROOT, 'server', 'public', 'assets', 'backgrounds', 'lobby-forest.jpg')
PUBLIC = os.path.join(ROOT, 'client', 'public')
ICONS = os.path.join(PUBLIC, 'icons')
LOGO = os.path.join(ROOT, 'design-sources', 'brand', 'איקון-ראשי.png')
EMBLEM = os.path.join(ROOT, 'client', 'src', 'assets', 'brand', 'emblem.webp')
BRAND_BG = (11, 15, 25)   # #0b0f19

NAVY = (7, 11, 20)
GOLD = (223, 183, 108)
GOLD_LIGHT = (246, 221, 155)
FONTS = 'C:/Windows/Fonts'


def load_logo():
    """הלוגו המקורי, חתוך לפי השקיפות וממורכז בריבוע שקוף."""
    logo = Image.open(LOGO).convert('RGBA')
    box = logo.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
    logo = logo.crop(box)
    side = max(logo.size)
    square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    square.paste(logo, ((side - logo.width) // 2, (side - logo.height) // 2))
    return square


def build_icon(logo, size, ratio, background=None):
    """הקטנה של הלוגו ל-ratio מהאייקון. background: צבע מלא, או None לשקוף."""
    inner = round(size * ratio)
    small = logo.resize((inner, inner), Image.LANCZOS)
    base = Image.new('RGBA', (size, size), background + (255,) if background else (0, 0, 0, 0))
    offset = (size - inner) // 2
    base.alpha_composite(small, (offset, offset))
    return base.convert('RGB') if background else base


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
    os.makedirs(os.path.dirname(EMBLEM), exist_ok=True)
    logo = load_logo()
    build_icon(logo, 192, 0.96).save(os.path.join(ICONS, 'icon-192.png'), optimize=True)
    build_icon(logo, 512, 0.96).save(os.path.join(ICONS, 'icon-512.png'), optimize=True)
    build_icon(logo, 512, 0.72, BRAND_BG).save(os.path.join(ICONS, 'maskable-512.png'), optimize=True)
    build_icon(logo, 180, 0.86, BRAND_BG).save(os.path.join(ICONS, 'apple-touch-icon.png'), optimize=True)
    build_icon(logo, 48, 1).save(os.path.join(PUBLIC, 'favicon.png'), optimize=True)
    # כל גודל מוקטן ישירות מהמקור, וממלא את כל השטח כדי להישאר ברור
    frames = [build_icon(logo, size, 1) for size in (48, 32, 16)]
    frames[0].save(os.path.join(PUBLIC, 'favicon.ico'), sizes=[f.size for f in frames], append_images=frames[1:])
    build_icon(logo, 320, 1).save(EMBLEM, quality=88, method=6)
    print('נבנו כל האייקונים מהלוגו המקורי')
    if '--og' in sys.argv:
        build_og()
        print('נבנתה og-image.jpg')


if __name__ == '__main__':
    main()
