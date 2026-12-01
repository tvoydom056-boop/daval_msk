from pathlib import Path
import hashlib
import json
import re
from PIL import Image, ImageDraw, ImageFont

root = Path.cwd()
collection = root / 'concepts/online-albums/assets/concepts/nostalgic-collage-trials-20261129'
out = root / 'output/album-warm/nostalgic-collage-trials-20261129'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda p: json.loads(p.read_text(encoding='utf-8'))
write = lambda p, d: p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
baseline = read(out / 'baseline.json')
changed = [p for p, h in baseline['files'].items() if sha(root / p) != h]
assert not changed, changed
records = []
for series, prefix in [('floral', 'A'), ('duotone', 'B')]:
    registry = collection / series / 'prompts.json'
    data = read(registry)
    assert len(data['entries']) == 5
    for number, entry in enumerate(data['entries'], 1):
        assert entry.get('acceptedGpt', entry.get('accepted')) is True, entry['id']
        source = collection / series / entry['source']
        digest = sha(source)
        assert digest == entry['sourceSha256'], entry['id']
        assert entry['fictional_people'] is True and entry.get('userApproval') is False
        assert entry['title'] in entry['prompt'] and len(entry['prompt']) > 500
        assert not re.search(r'[A-Za-z]:[/\\]+Users|/Users/', json.dumps(entry))
        with Image.open(source) as image:
            image.load()
            assert image.format == 'PNG' and image.size == (1536, 1024)
        records.append({'id': entry['id'], 'label': prefix + str(number), 'series': series, 'title': entry['title'], 'source': source.relative_to(collection).as_posix(), 'width': 1536, 'height': 1024, 'bytes': source.stat().st_size, 'sha256': digest, 'tool': 'OpenAI built-in imagegen', 'fictionalPeople': True, 'userApproval': False, 'promptRef': {'path': registry.relative_to(collection).as_posix(), 'entryId': entry['id'], 'entrySha256': hashlib.sha256(json.dumps(entry, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')).hexdigest()}})
assert len(records) == len({e['sha256'] for e in records}) == 10

sheet = Image.new('RGB', (2200, 3880), '#eee8da')
draw = ImageDraw.Draw(sheet)
font_path = Path('C:/Windows/Fonts/arial.ttf')
assert font_path.exists()
font = ImageFont.truetype(str(font_path), 34)
draw.text((36, 18), 'A / Семейные вырезки и цветочная бумага', font=font, fill='#694a34')
draw.text((1136, 18), 'B / Более плотный двухкрасочный коллаж', font=font, fill='#2c5550')
for index, record in enumerate(records):
    column, row = (0 if record['series'] == 'floral' else 1), index % 5
    x, y = column * 1100 + 30, 80 + row * 760
    draw.text((x, y), record['label'] + '. ' + record['title'], font=font, fill='#4a453d')
    with Image.open(collection / record['source']) as image:
        image = image.convert('RGB')
        image.thumbnail((1040, 694), Image.Resampling.LANCZOS)
        sheet.paste(image, (x, y + 46))
sheet_path = collection / 'comparison-10.jpg'
sheet.save(sheet_path, quality=94)

manifest = {'schemaVersion': 1, 'date': '2026-11-29', 'status': 'reviewed_static_trials', 'conceptCount': 10, 'groups': [{'id': 'floral', 'labels': 'A1-A5', 'count': 5}, {'id': 'duotone', 'labels': 'B1-B5', 'count': 5}], 'generator': 'OpenAI built-in imagegen', 'userApproval': False, 'concepts': records, 'technicalComparison': {'path': 'comparison-10.jpg', 'sha256': sha(sheet_path), 'bytes': sheet_path.stat().st_size, 'width': 2200, 'height': 3880, 'method': 'Only proportional resizing and labelled side-by-side arrangement; source PNG bytes unchanged'}, 'productScope': 'Ten single-spread trial concepts, not ten five-page production books. Existing40-book site unchanged.'}
write(collection / 'manifest.json', manifest)
independent = read(out / 'independent-review.json')
assert str(independent.get('status')).upper() == 'PASS'
review_text = json.dumps(independent)
assert all(e['sha256'] in review_text for e in records), 'Independent review does not cover current10 sources'
assert not re.search(r'[A-Za-z]:[/\\]+Users|/Users/', review_text)
write(collection / 'independent-review.json', independent)
qa = {'schemaVersion': 1, 'date': '2026-11-29', 'status': 'PASS', 'sourceCount': 10, 'uniqueSourceCount': 10, 'nativeDimensions': [1536, 1024], 'sourceHashes': {e['source']: e['sha256'] for e in records}, 'protectedStartingAtlasFiles': len(baseline['files']), 'startingAtlasChanged': changed, 'primaryNativeReview': 'All10 PNG individually viewed by assigned GPT artists; root compared both five-image groups', 'independentReview': {'path': 'independent-review.json', 'sha256': sha(collection / 'independent-review.json'), 'userApproval': False}, 'comparison': {'path': 'comparison-10.jpg', 'sha256': sha(sheet_path)}, 'scope': 'Static PNG validation and artwork review only; no new browser/runtime PASS claimed', 'limitations': ['Trial directions awaiting user selection', 'Some title/photo border margins in duotone02-04 are tighter than the conservative60px prompt guide; faces/titles do not cross the fold', 'No editor, page animation, print or PDF checks for these static trials'], 'branch': 'site/album-collage-trials', 'noPublication': True}
write(collection / 'qa.json', qa)
readme_path = collection / 'README.md'
text = readme_path.read_text(encoding='utf-8')
start = text.index('\n## ')
end = text.index('\n## ', start + 5)
table = '\n## Посмотреть варианты\n\n![Две серии по пять пробных разворотов](comparison-10.jpg)\n\n| Вариант | Название | Оригинал |\n| --- | --- | --- |\n'
for entry in records:
    table += f'| {entry["label"]} | {entry["title"]} | [PNG1536x1024]({entry["source"]}) |\n'
text = text[:start] + table + '\n' + text[end:]
text = text.replace('Все PNG создаются', 'Все PNG созданы')
text = text.replace('[Общий manifest](manifest.json),', '[Общий manifest](manifest.json), [независимый просмотр](independent-review.json),')
readme_path.write_text(text, encoding='utf-8')
write(out / 'STATE.json', {'task': '10nostalgiccollagetrials', 'status': 'COMPLETE', 'scope': 'Five floral cutout trials and five denser duotone trials', 'branch': 'site/album-collage-trials', 'paths': ['concepts/online-albums/assets/concepts/nostalgic-collage-trials-20261129/README.md', 'concepts/online-albums/assets/concepts/nostalgic-collage-trials-20261129/manifest.json'], 'checks': '10native PNG,10unique SHA,10primary+independent GPT views,644starting atlas files unchanged', 'nextStep': 'User selects preferred A/B trial directions', 'publication': 'None'})
print(json.dumps({'status': 'PASS', 'sources': len(records), 'protectedUnchanged': len(baseline['files']), 'comparisonSha256': sha(sheet_path)}))
