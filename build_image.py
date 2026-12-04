#!/usr/bin/env python3
"""Build entry.png for news-image-20261204.

Draws a 1024x1024 newspaper front page for Friday 4 December 2026 with
Pillow (DejaVu fonts). All headlines are verified from Reuters / OneTurn /
Horizon summaries read on 2026-12-04 ~01:00 UTC. Text is drawn with real
fonts (no AI image generation), so every word is legible.
"""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "entry.png")
W, H = 1024, 1024
FONT_DIR = "/usr/share/fonts/truetype/dejavu"

def font(name, size):
    return ImageFont.truetype(os.path.join(FONT_DIR, name), size)

SERIF_B = lambda s: font("DejaVuSerif-Bold.ttf", s)
SERIF = lambda s: font("DejaVuSerif.ttf", s)
SANS_B = lambda s: font("DejaVuSans-Bold.ttf", s)
SANS = lambda s: font("DejaVuSans.ttf", s)
MONO = lambda s: font("DejaVuSansMono.ttf", s)

BLACK = (15, 15, 15)
RED = (155, 28, 28)
GREY = (90, 90, 90)
RULE = (40, 40, 40)

img = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(img)

def wrap(text, f, max_w):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= max_w:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

def center(y, text, f, fill=BLACK):
    d.text(((W - d.textlength(text, font=f)) / 2, y), text, font=f, fill=fill)

def rule(y, x0=32, x1=992, width=2):
    d.line([(x0, y), (x1, y)], fill=RULE, width=width)

# --- border ---
d.rectangle([16, 16, W - 17, H - 17], outline=BLACK, width=3)

# --- masthead ---
center(30, "THE WORLD", SERIF_B(104))
rule(150)
center(160, "F R I D A Y  4  D E C E M B E R  2 0 2 6", SANS(21))
center(188, "ONE DAY  ·  ONE PICTURE", SANS_B(17), fill=GREY)
rule(216)

# --- lead kicker + headline ---
center(228, "KYIV  ·  UKRAINE", SANS_B(19), fill=RED)
center(254, "KYIV MOURNS ITS DEAD", SERIF_B(56))
stand = ("Russian missile hits a shopping centre in Obolon on the third straight "
         "day of daytime strikes — four killed; the city declares "
         "4 December a day of mourning.")
sy = 318
for line in wrap(stand, SERIF(23), 928):
    center(sy, line, SERIF(23))
    sy += 30

# --- drawn panel: Kyiv skyline at dusk, smoke over Obolon ---
px0, py0, px1, py1 = 32, 384, 992, 554
panel = Image.new("RGB", (px1 - px0, py1 - py0))
pd = ImageDraw.Draw(panel)
pw, ph = panel.size
for yy in range(ph):
    t = yy / ph
    r = int(43 + (214 - 43) * t)
    g = int(58 + (138 - 58) * t)
    b = int(85 + (75 - 85) * t)
    pd.line([(0, yy), (pw, yy)], fill=(r, g, b))
# glow at impact point
glow = Image.new("RGB", (pw, ph), (0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([pw * 0.60 - 90, ph - 150, pw * 0.60 + 90, ph + 30], fill=(255, 120, 40))
panel = Image.blend(panel, Image.composite(glow, panel, glow.convert("L").point(lambda v: v // 3)), 0.0)
pd = ImageDraw.Draw(panel)
# smoke plume
smoke = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
sd = ImageDraw.Draw(smoke)
for (cx, cy, rr, a) in [(640, 60, 46, 90), (610, 95, 60, 80), (660, 105, 52, 70),
                        (590, 135, 66, 60), (650, 145, 58, 55), (620, 170, 70, 45)]:
    sd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(200, 200, 200, a))
panel = Image.alpha_composite(panel.convert("RGBA"), smoke).convert("RGB")
pd = ImageDraw.Draw(panel)
# skyline silhouettes
import random
random.seed(4)
x = 0
while x < pw:
    bw = random.randint(34, 72)
    bh = random.randint(45, 120)
    pd.rectangle([x, ph - bh, x + bw, ph], fill=(18, 18, 26))
    for wy in range(ph - bh + 8, ph - 8, 14):
        for wx in range(x + 6, x + bw - 6, 12):
            if random.random() < 0.28:
                pd.rectangle([wx, wy, wx + 5, wy + 7], fill=(255, 215, 106))
    x += bw + random.randint(2, 10)
# impact glow building
pd.rectangle([pw * 0.60 - 26, ph - 96, pw * 0.60 + 26, ph], fill=(18, 18, 26))
pd.ellipse([pw * 0.60 - 22, ph - 104, pw * 0.60 + 22, ph - 72], fill=(255, 110, 30))
img.paste(panel, (px0, py0))
d.rectangle([px0, py0, px1, py1], outline=BLACK, width=2)
center(560, "Smoke over Kyiv's Obolon district after Thursday's strike.  Illustration.",
       SERIF(16), fill=GREY)
rule(586)

# --- story grid: 2 columns x 4 rows ---
stories = [
    ("MARKETS", "Bitcoin slumps",
     "Bitcoin falls sharply after US tech firms urge stronger encryption; gold holds near $3,759."),
    ("GAZA", "Floods drown the tents",
     "Torrential rain floods more than 20,000 tents; a five-year-old and a six-year-old drown."),
    ("STRAIT OF HORMUZ", "Mines in the strait",
     "Iran says more tankers hit sea mines as the US blockade continues."),
    ("WASHINGTON", "Chips and the Senate",
     "Nvidia chief Jensen Huang tells senators some chips were smuggled to China."),
    ("NEW DELHI", "A bigger parliament",
     "India's upper house approves a bill to expand parliament."),
    ("KATHMANDU", "4,000 declared dead",
     "Nepal declares the missing from August's floods dead, so families can claim certificates."),
    ("CLIMATE", "El Niño peaks",
     "The UN weather agency says the strongest El Niño on record will peak in the coming weeks."),
    ("PORT-AU-PRINCE", "Haiti fights back",
     "Haitian and Salvadoran forces secure a base near the capital in a win against gangs."),
]
col_w = 464
col_x = [32, 528]
row_y = 598
row_h = 88
for i, (kicker, head, body) in enumerate(stories):
    cx = col_x[i % 2]
    cy = row_y + (i // 2) * row_h
    d.text((cx, cy), kicker, font=SANS_B(15), fill=RED)
    d.text((cx, cy + 20), head, font=SERIF_B(25), fill=BLACK)
    by = cy + 50
    for line in wrap(body, SANS(16), col_w)[:2]:
        d.text((cx, by), line, font=SANS(16), fill=BLACK)
        by += 20

# --- markets strip + footer ---
fy = row_y + 4 * row_h + 6
rule(fy)
center(fy + 10, "MARKETS  ·  24H     BTC $56,168  –6.0%      ETH $1,577  –5.2%      SOL $66.46  –8.2%      GOLD ~$3,759",
       MONO(15))
center(fy + 34, "THE WORLD IN ONE PICTURE  ·  4 DECEMBER 2026  ·  SOURCES: REUTERS, ONETURN, HORIZON",
       SANS(13), fill=GREY)

img.save(OUT, "PNG", optimize=True)
print("saved", OUT, os.path.getsize(OUT), "bytes", img.size)
