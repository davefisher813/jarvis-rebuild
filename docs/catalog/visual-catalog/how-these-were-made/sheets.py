import os, sys, glob, shutil
from PIL import Image, ImageDraw, ImageFont
SRC = sys.argv[1]
DST = "/home/user/jarvis-rebuild/docs/catalog/visual-catalog"
PICKS = "/home/user/jarvis-rebuild/docs/catalog/design-picks"
os.makedirs(DST, exist_ok=True)
bold = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
reg = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 24)
SHEETS = {
  "11-an-area-work": [("D7", "Numbers: boxes or words", [("", "B \u00b7 In words, in the head (recommended)"), ("D7-A", "A \u00b7 Stat boxes")]),
                      ("D12", "Where a page's own action sits", [("", "B \u00b7 One word on its section (recommended)"), ("D12-A", "A \u00b7 Words under the head"), ("D12-C", "C \u00b7 A plus in the top bar")])],
  "12-an-area-health": [("D11", "Health's two meanings", [("D11-A", "A \u00b7 Both called Health (today)"), ("D11-B", "B \u00b7 Area Health, gym Training (recommended)")])],
  "15-schedule": [("D9", "Where a place's settings live", [("D9-A", "A \u00b7 All in Settings (today)"), ("", "B \u00b7 At the place's foot (recommended)")])],
  "17-planner": [("D6", "The switch", [("", "A \u00b7 Segmented (recommended)"), ("D6-B", "B \u00b7 Underlined words"), ("D6-C", "C \u00b7 Chips")])],
  "20-email": [("D5", "The line", [("", "A \u00b7 Plain lines (recommended)"), ("D5-B", "B \u00b7 A small kind icon"), ("D5-C", "C \u00b7 Cards and icon tiles (today)")])],
  "30-brain": [("D10", "The Brain's grouping", [("D10-A", "A \u00b7 One list (today)"), ("", "B \u00b7 Memory, About You, What It Learned (recommended)")])],
  "33-contacts": [("D3", "The page head", [("", "A \u00b7 The stack's head (recommended)"), ("D3-B", "B \u00b7 The boxed header (today)"), ("D3-C", "C \u00b7 The name in the top bar only")])],
  "50-settings": [("D9", "Where a place's settings live", [("D9-A", "A \u00b7 All in Settings (today)"), ("", "B \u00b7 Each place owns its own (recommended)")])],
  "53-appearance": [("D4", "The section head", [("", "A \u00b7 Large words (recommended)"), ("D4-B", "B \u00b7 Small caps (today)")])],
  "60-a-task": [("D8", "A record", [("D8-A", "A \u00b7 The editor sheet (today)"), ("", "B \u00b7 A record page, Edit opens a sheet (recommended)")])],
}
def src(slug, opt, theme):
    return f"{SRC}/{slug}/{slug}{'-' + opt if opt else ''}{'' if theme == 'dark' else '-light'}.png"
n = 0
for d in sorted(glob.glob(f"{SRC}/*/")):
    slug = d.rstrip("/").split("/")[-1]
    if slug[0] not in "0123456789": continue
    os.makedirs(f"{DST}/{slug}", exist_ok=True)
    for f in glob.glob(f"{d}*.png"):
        base = os.path.basename(f)[:-4]
        theme = "light" if base.endswith("-light") else "dark"
        name = base[:-6] if theme == "light" else base
        Image.open(f).convert("RGB").save(f"{DST}/{slug}/{name}-{theme}.jpg", quality=86); n += 1
    for key, title, opts in SHEETS.get(slug, []):
        for theme in ["dark", "light"]:
            ims = [(o, l, Image.open(src(slug, o, theme)).convert("RGB")) for o, l in opts]
            W1 = 780
            ims = [(o, l, im.resize((W1, int(im.height * W1 / im.width)))) for o, l, im in ims]
            Hm = min(max(im.height for _, _, im in ims), 4400)
            M, G, top = 40, 40, 130
            s = Image.new("RGB", (M * 2 + len(ims) * W1 + (len(ims) - 1) * G, top + Hm + M), "white")
            dr = ImageDraw.Draw(s)
            dr.text((M, 26), f"{key} \u00b7 {title}  ({slug[3:].replace('-', ' ')}, {theme})", font=bold, fill="black")
            x = M
            for o, l, im in ims:
                dr.text((x, 82), l, font=reg, fill="black")
                s.paste(im.crop((0, 0, W1, min(im.height, Hm))), (x, top)); x += W1 + G
            s.save(f"{DST}/{slug}/{slug}-{key}-side-by-side-{theme}.jpg", quality=82)
# The F3 sidebar and the F7 agents' toggle fold into the catalog.
for pick, slug in [("F3", "04-the-sidebar"), ("F7", "06-the-room")]:
    os.makedirs(f"{DST}/{slug}", exist_ok=True)
    for f in glob.glob(f"{PICKS}/{pick}/*.jpg"):
        shutil.copy(f, f"{DST}/{slug}/{os.path.basename(f)}")
print("ok", n)
