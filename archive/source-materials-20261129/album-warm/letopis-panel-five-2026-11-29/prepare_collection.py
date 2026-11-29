import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sources = json.loads((HERE / 'generation-sources.local.json').read_text(encoding='utf-8'))
prompts = json.loads((HERE / 'prompts.json').read_text(encoding='utf-8'))
previous_paths = [ROOT / 'research/letopis-thirty-styles-2026-11-29/manifest.json', HERE.parent / 'letopis-twenty-more-2026-11-29/manifest.json']
previous = {x['sha256'] for p in previous_paths for x in json.loads(p.read_text(encoding='utf-8'))['entries']}
entries = []
for row in sources:
    target = HERE / row['file']
    data = target.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    assert data == Path(row['sourcePath']).read_bytes()
    assert digest not in previous
    with Image.open(target) as image:
        image.load()
        assert image.format == 'PNG' and image.size == (1024, 1536)
    job = next(j for j in prompts['jobs'] if j['id'] == row['number'])
    entries.append({k: row[k] for k in ('number', 'title', 'file')} | {
        'width': 1024, 'height': 1536, 'bytes': len(data), 'sha256': digest,
        'origin': 'Built-in image_gen, 2026-11-29; user-provided style references and fictional project photography',
        'references': job['refs'], 'palette': job['palette'],
    })
assert [e['number'] for e in entries] == list(range(51, 56))
assert len({e['sha256'] for e in entries}) == 5
manifest = {'date': '2026-11-29', 'status': '5 static raster design concepts, not implemented websites', 'entries': entries}
(HERE / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
readme = ['# Летопись: пять историй двора', '',
          'Пять статичных макетов 51-55: главная и пример страницы памяти в эстетике панельного дома. Встроенный image_gen, 29.11.2026. Люди на фотографиях вымышлены. Исходные пользовательские цитаты и сторонние люди из референсов не перенесены.', '',
          'Общий язык: оконная сетка, холодный двор и тёплый домашний свет, фактура бетона и бумаги, фотоколлаж, один выразительный цвет. Варианты различаются композицией, палитрой и типографикой.', '',
          '[Точные промпты](prompts.json), [manifest с происхождением](manifest.json), [локальные референсы](references/manifest.json). Нарисованные кнопки и главы не являются реализацией сайта.', '',
          '| Номер | Концепт |', '| --- | --- |']
readme.extend(f"| {e['number']} | [{e['title']}]({e['file']}) |" for e in entries)
(HERE / 'README.md').write_text('\n'.join(readme) + '\n', encoding='utf-8')
archive_path = HERE / 'letopis-panel-five-concepts.zip'
with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
    for e in entries:
        archive.write(HERE / e['file'], e['file'])
with ZipFile(archive_path) as archive:
    assert archive.namelist() == [e['file'] for e in entries] and archive.testzip() is None
for e in entries:
    assert all((HERE / ref).is_file() for ref in e['references'])
qa = {'date': '2026-11-29', 'count': 5, 'numbers': '51-55', 'dimensions': [1024, 1536],
      'allDecoded': True, 'uniqueHashes': 5, 'noDuplicateOfPrevious50': True,
      'originalBytesPreserved': True, 'referencesExist': True,
      'visualReview': {'root': [51, 52, 53, 54], 'independentGpt': [55],
                       'scope': 'Complete two-section mockup, Russian name/dates/headings, natural fictional faces, recognizable panel-house theme; no third-party people or copied quotations; not automated OCR or website behavior'},
      'zipEntries': 5, 'zipCrcValid': True, 'zipBytes': archive_path.stat().st_size}
(HERE / 'asset-qa.json').write_text(json.dumps(qa, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(qa, ensure_ascii=False))
