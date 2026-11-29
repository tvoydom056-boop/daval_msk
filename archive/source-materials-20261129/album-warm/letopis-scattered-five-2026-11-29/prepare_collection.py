import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sources = json.loads((HERE / 'generation-sources.local.json').read_text(encoding='utf-8'))
jobs = json.loads((HERE / 'prompts.json').read_text(encoding='utf-8'))['jobs']
old_paths = [ROOT / 'research/letopis-thirty-styles-2026-11-29/manifest.json'] + [HERE.parent / f / 'manifest.json' for f in ['letopis-twenty-more-2026-11-29', 'letopis-panel-five-2026-11-29', 'letopis-sprite-five-2026-11-29']]
old_hashes = {e['sha256'] for p in old_paths for e in json.loads(p.read_text(encoding='utf-8'))['entries']}
entries = []
for row in sources:
    file = HERE / row['file']
    data = file.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    assert data == Path(row['sourcePath']).read_bytes() and sha not in old_hashes
    with Image.open(file) as image:
        image.load()
        assert image.format == 'PNG' and image.size == (1024, 1536)
    job = next(j for j in jobs if j['id'] == row['number'])
    assert all((HERE / ref).is_file() for ref in job['refs'])
    entries.append({k: row[k] for k in ('number', 'title', 'file')} | {
        'width': 1024, 'height': 1536, 'bytes': len(data), 'sha256': sha,
        'origin': 'Built-in image_gen, 2026-11-29, corrected user brief: small separate sprite accents across both existing sections',
        'references': job['refs'],
    })
assert [e['number'] for e in entries] == list(range(61, 66))
assert len({e['sha256'] for e in entries}) == 5
(HERE / 'manifest.json').write_text(json.dumps({'date': '2026-11-29', 'status': 'Five corrected static webpage concepts; no street/shelf scene; not implemented websites', 'spriteManifest': '../../../assets/collections/letopis-retro-sprites/manifest.json', 'entries': entries}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
lines = ['# Летопись: детали между строк', '',
         'Пользователь уточнил: отдельные небольшие предметы нужно распределять по всей странице, как декор вокруг фотографий во втором референсе. Общая полоса двора, дорога, полка или подиум не подходят. Сохранён выбранный вариант 48 с тёплым семейным окном.', '',
         'Подготовлены [10 отдельных PNG-спрайтов](../../../assets/collections/letopis-retro-sprites/README.md): шесть новых и четыре переиспользованных. Пять статичных макетов ниже используют разную плотность и ритм их размещения. Люди вымышлены; это картинки для выбора оформления, без реализации интерактива.', '',
         '[Точные промпты](prompts.json), [масштабирование деталей 65](iteration-65.json), [происхождение и SHA](manifest.json). Встроенный image_gen, 29.11.2026. Промежуточные листы объектов в references служат только визуальными входами, не заменяют отдельные PNG.', '',
         '| Номер | Макет |', '| --- | --- |']
lines.extend(f"| {e['number']} | [{e['title']}]({e['file']}) |" for e in entries)
(HERE / 'README.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
archive_path = HERE / 'letopis-scattered-five-concepts.zip'
with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
    for e in entries:
        archive.write(HERE / e['file'], e['file'])
with ZipFile(archive_path) as archive:
    assert archive.namelist() == [e['file'] for e in entries] and archive.testzip() is None
qa = {'date': '2026-11-29', 'count': 5, 'numbers': '61-65', 'dimensions': [1024, 1536],
      'allDecoded': True, 'uniqueHashes': 5, 'noDuplicateOfPrevious60': True,
      'originalBytesPreserved': True, 'referencesExist': True,
      'visualReview': {'root': [61, 62, 63, 65], 'independentGpt': [64],
                       'scope': 'Both complete sections; small separate accents in different vertical positions, no new continuous street/shelf/scenery; text/faces remain readable and unobscured. Concept65 selectedv2 with reduced object scale. Not automated OCR or implemented interaction.'},
      'zipEntries': 5, 'zipCrcValid': True, 'zipBytes': archive_path.stat().st_size}
(HERE / 'asset-qa.json').write_text(json.dumps(qa, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(qa, ensure_ascii=False))
