# Builds the Mac app icon (icon.png, 1024) and the installer window background (dmg-bg.png + @2x)
# from the Android launcher art. Run: python3 mac/assets/make_art.py (needs Pillow).
import os, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, '..', '..', 'app', 'src', 'main', 'res', 'drawable-xxxhdpi')
FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
FONT_M = '/usr/share/fonts/opentype/inter/Inter-Medium.otf'

def launcher(size):
    bg = Image.open(os.path.join(RES, 'ic_launcher_background.png')).convert('RGBA')
    fg = Image.open(os.path.join(RES, 'ic_launcher_foreground.png')).convert('RGBA')
    im = Image.alpha_composite(bg, fg)
    c = im.size[0] * 18 // 108                     # adaptive icon: keep the inner 72dp
    im = im.crop((c, c, im.size[0] - c, im.size[0] - c))
    return im.resize((size, size), Image.LANCZOS)

def squircle_mask(size, r):
    m = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), r * 4, fill=255)
    return m.resize((size, size), Image.LANCZOS)

def app_icon():
    S, B = 1024, 824                                  # Apple grid: 824 body on a 1024 canvas
    body = launcher(B); body.putalpha(squircle_mask(B, 185))
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    sh.paste((0, 0, 0, 110), (100, 112), squircle_mask(B, 185))
    out = Image.alpha_composite(out, sh.filter(ImageFilter.GaussianBlur(14)))
    out.alpha_composite(body, (100, 100))
    hi = Image.new('L', (B, B), 0)                     # thin top highlight
    ImageDraw.Draw(hi).rounded_rectangle((2, 2, B - 3, B - 3), 183, outline=60, width=3)
    hl = Image.new('RGBA', (B, B), (255, 255, 255, 0)); hl.putalpha(ImageChops.multiply(hi, Image.linear_gradient('L').rotate(180).resize((B, B))))
    out.alpha_composite(hl, (100, 100))
    out.save(os.path.join(HERE, 'icon.png'))

def dmg_bg(k):
    W, H = 660 * k, 420 * k
    im = Image.new('RGB', (W, H))
    px = im.load()
    for y in range(H):                                 # dark navy radial glow
        for x in range(0, W):
            d = math.hypot((x - W / 2) / W, (y - H * 0.55) / H)
            t = max(0.0, 1 - d * 1.6)
            px[x, y] = (int(11 + 14 * t), int(12 + 22 * t), int(16 + 46 * t))
    im = im.convert('RGBA')
    d = ImageDraw.Draw(im)
    # icon positions (Finder coords, 1x): app at (170,235), Applications at (490,235)
    for cx in (170, 490):                              # soft pads under the icons
        pad = Image.new('RGBA', im.size, (0, 0, 0, 0))
        ImageDraw.Draw(pad).ellipse(((cx - 95) * k, 300 * k, (cx + 95) * k, 330 * k), fill=(0, 0, 0, 120))
        im = Image.alpha_composite(im, pad.filter(ImageFilter.GaussianBlur(10 * k)))
    # glowing amber arc arrow
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0)); g = ImageDraw.Draw(glow)
    pts = []
    for i in range(41):
        t = i / 40
        x = 262 + (398 - 262) * t; y = 228 - 46 * math.sin(math.pi * t)
        pts.append((x * k, y * k))
    dashes = [pts[i:i + 3] for i in range(0, len(pts) - 4, 4)]
    for layer, (w, col, blur) in enumerate([(10, (255, 176, 32, 150), 8), (4, (255, 196, 70, 255), 0)]):
        L = Image.new('RGBA', im.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(L)
        for seg in dashes: ld.line(seg, fill=col, width=w * k)
        hx, hy = pts[-1]; ang = math.atan2(pts[-1][1] - pts[-4][1], pts[-1][0] - pts[-4][0])
        a = 16 * k
        ld.polygon([(hx + a * math.cos(ang), hy + a * math.sin(ang)),
                    (hx + a * math.cos(ang + 2.4), hy + a * math.sin(ang + 2.4)),
                    (hx + a * math.cos(ang - 2.4), hy + a * math.sin(ang - 2.4))], fill=col)
        if blur: L = L.filter(ImageFilter.GaussianBlur(blur * k))
        im = Image.alpha_composite(im, L)
    d = ImageDraw.Draw(im)
    f1 = ImageFont.truetype(FONT, 30 * k); f2 = ImageFont.truetype(FONT_M, 15 * k); f3 = ImageFont.truetype(FONT_M, 12 * k)
    def center(y, text, font, fill):
        w = d.textlength(text, font=font); d.text(((W - w) / 2, y * k), text, font=font, fill=fill)
    center(44, 'ThorSport', f1, (255, 255, 255))
    center(86, 'Drag ThorSport onto Applications', f2, (255, 196, 70))
    center(380, 'First launch: System Settings > Privacy & Security > Open Anyway', f3, (150, 160, 180))
    im.convert('RGB').save(os.path.join(HERE, 'dmg-bg' + ('@2x' if k == 2 else '') + '.png'))

app_icon(); dmg_bg(1); dmg_bg(2)
