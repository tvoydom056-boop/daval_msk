import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sources = json.loads((HERE / 'generation-sources.local.json').read_text(encoding='utf-8'))
jobs = json.loads((HERE / 'prompts.json').read_text(encoding='utf-8'))['jobs']
previous = json.loads((ROOT / 'research/letopis-thirty-styles-2026-11-29/manifest.json').read_text(encoding='utf-8'))['entries']
previous_hashes = {x['sha256'] for x in previous}
entries = []
for row in sources:
    target = HERE / row['file']
    data = target.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    assert data == Path(row['sourcePath']).read_bytes(), row['number']
    assert digest not in previous_hashes, row['number']
    with Image.open(target) as image:
        image.load()
        width, height = image.size
        assert image.format == 'PNG'
        assert (width, height) == (1024, 1536), image.size
    entries.append({key: row[key] for key in ('number', 'title', 'family', 'file')} | {
        'width': width, 'height': height, 'bytes': len(data), 'sha256': digest,
        'origin': 'Built-in image_gen, 2026-11-29, fictional project photography; concept45 targeted hero background correction' if row['number'] == 45 else 'Built-in image_gen, 2026-11-29, fictional project photography',
    })
assert [x['number'] for x in entries] == list(range(31, 51))
assert len({x['sha256'] for x in entries}) == 20
assert len(jobs) == 20
manifest = {
    'date': '2026-11-29',
    'status': '20 static raster design concepts, not implemented websites; continuation31-50',
    'referenceAssets': ['../../../letopis/assets/img/family-1985.jpg', '../../../letopis/assets/img/nikolay-bw.jpg', '../../../letopis/assets/img/bridge-1967.jpg'],
    'entries': entries,
}
(HERE / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
lines = [
    '# Летопись: ещё 20 стилистик', '',
    'Статичные концепты31-50: главная услуги и пример страницы памяти. Встроенный image_gen, 29.11.2026. Фотографии проекта и люди вымышлены. Нарисованная навигация не является реализацией сайта.', '',
    'Серия продолжает прежние30. [Точные промпты](prompts.json), [уточнение45](iteration-45.json), [состав и происхождение](manifest.json).', '',
    '| Номер | Концепт | Направление |', '| --- | --- | --- |',
]
lines.extend(f"| {x['number']} | [{x['title']}]({x['file']}) | {x['family']} |" for x in entries)
(HERE / 'README.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
archive_path = HERE / 'letopis-20-more-concepts.zip'
with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
    for row in entries:
        archive.write(HERE / row['file'], row['file'])
with ZipFile(archive_path) as archive:
    assert len(archive.namelist()) == 20
    assert archive.testzip() is None
    assert archive.namelist() == [x['file'] for x in entries]
qa = {
    'date': '2026-11-29', 'count': 20, 'numbers': '31-50',
    'allDecoded': True, 'dimensions': [1024, 1536], 'uniqueHashes': 20,
    'noDuplicateOfPrevious30': True, 'originalBytesPreserved': True,
    'zipEntries': 20, 'zipCrcValid': True, 'zipBytes': archive_path.stat().st_size,
    'visualReview': {
        'root': [31, 32, 34, 36, 38, 39, 42, 43, 45, 46, 47, 49],
        'independentGpt': [33, 35, 37, 40, 41, 44, 48, 50],
        'correction': '45 original paper V-fold rejected; selectedv2 flat front-facing separate sheets',
        'scope': 'Both full sections, Russian titles/name/dates, natural faces, distinct direction, no open book or mourning cliches; not automated OCR or website behavior',
    },
}
(HERE / 'asset-qa.json').write_text(json.dumps(qa, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(qa, ensure_ascii=False))
