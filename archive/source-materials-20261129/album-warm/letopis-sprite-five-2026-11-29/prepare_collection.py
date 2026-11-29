import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sources = json.loads((HERE / 'generation-sources.local.json').read_text(encoding='utf-8'))
prompts = json.loads((HERE / 'prompts.json').read_text(encoding='utf-8'))
old_manifests = [ROOT / 'research/letopis-thirty-styles-2026-11-29/manifest.json', HERE.parent / 'letopis-twenty-more-2026-11-29/manifest.json', HERE.parent / 'letopis-panel-five-2026-11-29/manifest.json']
old_hashes = {e['sha256'] for p in old_manifests for e in json.loads(p.read_text(encoding='utf-8'))['entries']}
entries = []
for row in sources:
    file = HERE / row['file']
    data = file.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    assert data == Path(row['sourcePath']).read_bytes()
    assert sha not in old_hashes
    with Image.open(file) as image:
        image.load()
        assert image.format == 'PNG' and image.size == (1024, 1536)
    job = next(j for j in prompts['jobs'] if j['id'] == row['number'])
    assert len(job['refs']) <= 5
    assert all((HERE / ref).is_file() for ref in job['refs'])
    entries.append({k: row[k] for k in ('number', 'title', 'file')} | {
        'width': 1024, 'height': 1536, 'bytes': len(data), 'sha256': sha,
        'origin': 'Built-in image_gen, 2026-11-29; selected user concept48, fictional project photographs and reused sprite references',
        'references': job['refs'], 'interactionIdea': job['interaction'],
        'interactionStatus': 'Visual proposal only; not implemented',
    })
assert [e['number'] for e in entries] == list(range(56, 61))
assert len({e['sha256'] for e in entries}) == 5
manifest = {'date': '2026-11-29', 'status': '5 static full-page raster concepts with object sprite compositions; not implemented interactive websites or individual transparent sprite assets', 'entries': entries}
(HERE / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
readme = ['# Летопись: двор в миниатюре', '',
          'Пять статичных макетов 56-60 развивают выбранное «Ночное окно» 48: тёмно-зелёный фон, янтарный свет, немного развёрнутая стенка с семейным окном и предметные спрайты советского быта. Главная и пример страницы памяти показаны целиком. Встроенный image_gen, 29.11.2026, люди вымышлены.', '',
          'Из библиотеки переиспользованы телефон и радио как референсы формы и материала. Подходящих готовых мини-пятиэтажки, трамвая и киоска не найдено; они созданы внутри новых макетов. Эти PNG являются страницами-концептами, отдельные прозрачные спрайты ещё не выделены.', '',
          '[Точные промпты](prompts.json), [manifest и происхождение](manifest.json). Подсветка, движение и выбор объектов ниже - идеи для реализации после выбора, а не готовые функции.', '',
          '| Номер | Макет | Идея взаимодействия |', '| --- | --- | --- |']
readme.extend(f"| {e['number']} | [{e['title']}]({e['file']}) | {e['interactionIdea']} |" for e in entries)
(HERE / 'README.md').write_text('\n'.join(readme) + '\n', encoding='utf-8')
archive_path = HERE / 'letopis-sprite-five-concepts.zip'
with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
    for e in entries:
        archive.write(HERE / e['file'], e['file'])
with ZipFile(archive_path) as archive:
    assert archive.namelist() == [e['file'] for e in entries] and archive.testzip() is None
qa = {'date': '2026-11-29', 'count': 5, 'numbers': '56-60', 'dimensions': [1024, 1536],
      'allDecoded': True, 'uniqueHashes': 5, 'noDuplicateOfPrevious55': True,
      'originalBytesPreserved': True, 'referencesExist': True,
      'visualReview': {'root': [56, 57, 59, 60], 'independentGpt': [58],
                       'scope': 'Complete two-section mockup, selected concept48 identity, warm family window and realistic separate house/tram/kiosk sprites, readable headings/name/dates and natural faces. Not automated OCR or actual interaction implementation.'},
      'zipEntries': 5, 'zipCrcValid': True, 'zipBytes': archive_path.stat().st_size}
(HERE / 'asset-qa.json').write_text(json.dumps(qa, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(qa, ensure_ascii=False))
