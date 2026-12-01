import hashlib
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
BASE = ROOT / 'concepts/online-albums/styles/assets/book-pages-20261129'
OUT = Path(__file__).parent
album_id = sys.argv[1]
review = json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
path = BASE / 'prompts' / (album_id + '.json')
data = json.loads(path.read_text(encoding='utf-8'))
state_path = OUT / (sys.argv[3] if len(sys.argv) > 3 else 'garden-travel-state.json')
state = json.loads(state_path.read_text(encoding='utf-8'))
for entry, actual in zip(data['entries'], review, strict=True):
    image_path = BASE / entry['source']
    with Image.open(image_path) as im:
        im.load()
        if im.size != (1536, 1024):
            raise ValueError('Unexpected size: ' + entry['id'])
    entry.update(note=actual['note'], alt=actual['alt'], accepted=True)
    record = next(x for x in state['entries'] if x['id'] == entry['id'])
    record.update(accepted=True, sha256=hashlib.sha256(image_path.read_bytes()).hexdigest(), bytes=image_path.stat().st_size, actualScenes=actual['scenes'], review=actual.get('risk', 'No critical defect observed in individual full-image inspection.'))
path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
state.update(generated=sum((BASE / f"originals/{x['id']}.png").exists() for x in state['entries']), accepted=sum(x['accepted'] for x in state['entries']))
state_path.write_text(json.dumps(state, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
first = ROOT / 'concepts/online-albums/styles/assets/art-20261129/originals' / (album_id + '.png')
canvas = Image.new('RGB', (1600, 1155), '#ede9df')
draw = ImageDraw.Draw(canvas)
for i, source in enumerate([first] + [BASE / e['source'] for e in data['entries']]):
    with Image.open(source) as im:
        im = im.convert('RGB')
        im.thumbnail((768, 512))
        x, y = 16 + (i % 2) * 800, 28 + (i // 2) * 385
        im.thumbnail((768, 345))
        canvas.paste(im, (x, y))
        draw.text((x, y - 19), f'{album_id} / {i+1:02}', fill='#403c35')
contact = OUT / (album_id + '-five-contact.jpg')
canvas.save(contact, quality=92)
print(json.dumps({'albumId':album_id, 'accepted':4, 'contact':contact.relative_to(ROOT).as_posix(), 'totalAccepted':state['accepted']}, ensure_ascii=True))
