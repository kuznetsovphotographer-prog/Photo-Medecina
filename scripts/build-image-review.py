"""Create review sheets and a read-only source inventory before filename migration."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'seo-images'
OUT.mkdir(parents=True, exist_ok=True)
if (OUT / 'source-inventory-before.json').exists():
    raise SystemExit('The historical migration inventory already exists; choose a new OUT folder for another audit.')
spec = spec_from_file_location('asset_helpers', ROOT / 'scripts' / 'prepare-assets.py')
helpers = module_from_spec(spec)
spec.loader.exec_module(helpers)
records = helpers.source_records(ROOT)
photos = json.loads((ROOT / 'src/data/photos.json').read_text(encoding='utf-8'))
by_id = {p['id']: p for p in photos}
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 18)

def inspect(record):
    source = record['original']
    item = {
        'id': record['id'], 'archiveRelative': record['relative'].as_posix(),
        'originalRelative': source.relative_to(ROOT / 'Оригинальные фото').as_posix() if source else None,
        'excluded': record['id'] in helpers.WEBSITE_EXCLUDED_IDS,
        'previousAlt': by_id.get(record['id'], {}).get('alt', record.get('alt', '')),
    }
    thumb = None
    if source:
        item.update(originalBytes=source.stat().st_size, originalMtimeNs=source.stat().st_mtime_ns,
                    originalSha256=sha256(source.read_bytes()).hexdigest())
        with Image.open(source) as opened:
            item['originalSize'] = ImageOps.exif_transpose(opened).size
            opened.draft('RGB', (1000, 800))
            thumb = ImageOps.exif_transpose(opened).convert('RGB')
            thumb.thumbnail((470, 320), Image.Resampling.LANCZOS)
    return item, thumb

with ThreadPoolExecutor(max_workers=4) as pool:
    reviewed = list(pool.map(inspect, records))
inventory = [item for item, _ in reviewed]
(OUT / 'source-inventory-before.json').write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
(OUT / 'manifest-before.json').write_text(json.dumps(photos, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

for label, start, end in [('a', 1, 90), ('b', 91, 180), ('c', 181, 252)]:
    subset = [(item, thumb) for item, thumb in reviewed if start <= item['id'] <= end and not item['excluded']]
    sheets = []
    for page, offset in enumerate(range(0, len(subset), 12), 1):
        entries = subset[offset:offset + 12]
        sheet = Image.new('RGB', (1470, 1560), '#fafbfc')
        draw = ImageDraw.Draw(sheet)
        for n, (item, thumb) in enumerate(entries):
            x, y = (n % 3) * 490, (n // 3) * 390
            if thumb: sheet.paste(thumb, (x + (490 - thumb.width) // 2, y + (330 - thumb.height) // 2))
            path = Path(item['originalRelative'])
            draw.text((x + 10, y + 334), f"{item['id']:03d} | {path.name}", font=font, fill='#000000')
            draw.text((x + 10, y + 359), path.parts[0], font=font, fill='#56616f')
        filename = f'review-{label}-{page:02d}.jpg'
        sheet.save(OUT / filename, quality=92)
        sheets.append({'path': str(OUT / filename), 'ids': [item['id'] for item, _ in entries]})
    (OUT / f'input-{label}.json').write_text(json.dumps({'entries': [item for item, _ in subset], 'sheets': sheets}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'records': len(inventory), 'originals': sum(bool(i['originalRelative']) for i in inventory), 'manifest': len(photos), 'sheets': len(list(OUT.glob('review-*.jpg')))}, ensure_ascii=False), flush=True)
