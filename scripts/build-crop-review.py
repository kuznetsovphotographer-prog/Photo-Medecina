"""Read-only framing audit: show the source and the site's current 3:2 thumbnail."""
import json
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'crop-review'
final = '--final' in sys.argv
if final:
    OUT = OUT / 'final'
OUT.mkdir(parents=True, exist_ok=True)
photos = json.loads((ROOT / 'src/data/photos.json').read_text(encoding='utf-8'))
stages = {p['id']: p['stage'] for p in json.loads((ROOT / 'src/data/gallery-stages.json').read_text(encoding='utf-8'))}
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 19)
small = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 15)
framing = json.loads((ROOT / 'src/data/photo-framing.json').read_text(encoding='utf-8')) if final else {}

def crop(image, position):
    target_ratio = 1.5
    w, h = image.size
    if w / h < target_ratio:
        cropped = w / target_ratio
        top = (h - cropped) * position / 100
        return image.crop((0, top, w, top + cropped))
    cropped = h * target_ratio
    left = (w - cropped) / 2
    return image.crop((left, 0, left + cropped, h))

for label, first, last in [('a', 1, 90), ('b', 91, 170), ('c', 171, 252)]:
    records = [p for p in photos if first <= p['id'] <= last]
    sheets = []
    for page, start in enumerate(range(0, len(records), 12), 1):
        entries = records[start:start+12]
        sheet = Image.new('RGB', (1500, 1360), '#e6eaf0')
        draw = ImageDraw.Draw(sheet)
        for n, p in enumerate(entries):
            x, y = n % 3 * 500, n // 3 * 340
            position = 35
            if p['height'] > p['width']:
                position = 0 if re.search('портрет|сотрудник|команд|врач|пациент', p['alt'], re.I) else 22
            if p['id'] == 177:
                position = 15
            profile = framing.get(str(p['id']), {})
            position = profile.get('y', position)
            with Image.open(ROOT / 'public' / p['thumbSrc'].lstrip('/')) as opened:
                image = ImageOps.exif_transpose(opened).convert('RGB')
            full = ImageOps.contain(image, (240, 286))
            preview = ImageOps.fit(crop(image, position), (240, 160))
            if profile.get('fit') == 'contain':
                preview = Image.new('RGB', (240, 160), '#f0f2f5')
                fitted = ImageOps.contain(image, (240, 160))
                preview.paste(fitted, ((240-fitted.width)//2, (160-fitted.height)//2))
            sheet.paste(full, (x + (250-full.width)//2, y+36+(286-full.height)//2))
            sheet.paste(preview, (x+255, y+84))
            draw.text((x+8, y+8), f"{p['id']:03d} | {stages[p['id']]} | Y {position}%", font=font, fill='#111111')
            draw.text((x+264, y+251), 'SOURCE left / CROP right', font=small, fill='#334155')
        file = OUT / f'crop-{label}-{page:02}.jpg'
        sheet.save(file, quality=94)
        sheets.append({'path': str(file), 'ids': [p['id'] for p in entries]})
    (OUT / f'input-{label}.json').write_text(json.dumps({'photos': records, 'sheets': sheets}, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'photos': len(photos), 'sheets': len(list(OUT.glob('crop-*.jpg')))}))
