import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
rows = json.loads((HERE / 'generation-sources.local.json').read_text(encoding='utf-8'))
jobs = json.loads((HERE / 'prompts.json').read_text(encoding='utf-8'))['jobs']
sources = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
source_ids = {e['id'] for e in sources['entries']}
old_paths = [ROOT / 'research/letopis-thirty-styles-2026-11-29/manifest.json'] + [HERE.parent / f / 'manifest.json' for f in ['letopis-twenty-more-2026-11-29', 'letopis-panel-five-2026-11-29', 'letopis-sprite-five-2026-11-29', 'letopis-scattered-five-2026-11-29']]
old_hashes = {e['sha256'] for p in old_paths for e in json.loads(p.read_text(encoding='utf-8'))['entries']}
entries = []
for row in rows:
    data = (HERE / row['file']).read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    assert data == Path(row['sourcePath']).read_bytes() and sha not in old_hashes
    with Image.open(HERE / row['file']) as image:
        image.load()
        assert image.format == 'PNG' and image.size == (1024, 1536)
    job = next(j for j in jobs if j['id'] == row['number'])
    assert set(row['sourceIds']).issubset(source_ids)
    assert all((HERE / ref).is_file() for ref in job['refs'])
    entries.append({k: row[k] for k in ('number', 'title', 'file', 'sourceIds')} | {
        'width': 1024, 'height': 1536, 'bytes': len(data), 'sha256': sha,
        'origin': 'Built-in image_gen, 2026-11-29; textual interpretation of CUA-observed public Pinterest thumbnails; only fictional project photos as image inputs',
    })
assert [e['number'] for e in entries] == list(range(66, 71))
assert len({e['sha256'] for e in entries}) == 5
manifest = {'date': '2026-11-29', 'status': 'Five new static design directions, not implemented websites', 'sources': 'sources.json', 'researchLimit': 'Only original235/236px public thumbnails observed; full pins/authorship not available; no reference-image downloads', 'entries': entries}
(HERE / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
lines = ['# Летопись: новые направления', '',
         'Пять новых растровых макетов 66-70 после ресёрча Pinterest. Пользователь отменил перенос прежних концептов на пробные фотографии и запросил другие визуальные варианты. Сохранено содержание услуги, старое окно со спрайтами не переиспользуется как дизайн.', '',
         'В Pinterest гостевой поиск перекрыт входом, но шесть уже загруженных публичных миниатюр просмотрены в CUA. Это превью235/236px, не полный просмотр пинов/досок; авторство не установлено. [Источник и наблюдения](SOURCES.md), [машинный реестр](sources.json). Чужие изображения не скачаны и не переданы генератору; абстрактные приёмы описаны текстом, входные фото проекта вымышлены.', '',
         '[Промпты image_gen](prompts.json), [состав и SHA](manifest.json). Это статичные изображения двух секций для выбора оформления; новые сайты и интерактив не реализованы.', '',
         '| Номер | Направление | Источники |', '| --- | --- | --- |']
lines.extend(f"| {e['number']} | [{e['title']}]({e['file']}) | {', '.join(e['sourceIds'])} |" for e in entries)
(HERE / 'README.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
archive_path = HERE / 'letopis-pinterest-new-concepts.zip'
with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
    for e in entries:
        archive.write(HERE / e['file'], e['file'])
with ZipFile(archive_path) as archive:
    assert archive.namelist() == [e['file'] for e in entries] and archive.testzip() is None
qa = {'date': '2026-11-29', 'count': 5, 'numbers': '66-70', 'dimensions': [1024, 1536],
      'allDecoded': True, 'uniqueHashes': 5, 'noDuplicateOfPrevious65': True,
      'originalBytesPreserved': True, 'referenceFilesAndSourceMappingsValid': True,
      'visualReview': {'root': [66, 67, 69, 70], 'independentGpt': [68],
                       'scope': 'Both complete sections, readable name/date/headings, natural fictional faces, distinct composition, no prior sprite/window design, no funeral/book cliches. Not automated OCR or website behavior.'},
      'zipEntries': 5, 'zipCrcValid': True, 'zipBytes': archive_path.stat().st_size}
(HERE / 'asset-qa.json').write_text(json.dumps(qa, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(qa, ensure_ascii=False))
