import hashlib
import json
from pathlib import Path, PureWindowsPath
from zipfile import ZIP_STORED, ZipFile

from PIL import Image


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
BASE_COLLECTION = HERE.parent / 'letopis-pinterest-new-2026-11-29'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    prompt_set = read_json(HERE / 'prompts.json')
    jobs = prompt_set['jobs']
    assert len(jobs) == 5
    assert [job['number'] for job in jobs] == list(range(71, 76))
    assert len({job['file'] for job in jobs}) == 5

    base_entries = {
        entry['number']: entry
        for entry in read_json(BASE_COLLECTION / 'manifest.json')['entries']
        if entry['number'] in (67, 68)
    }
    assert set(base_entries) == {67, 68}
    for entry in base_entries.values():
        base_file = BASE_COLLECTION / entry['file']
        assert hashlib.sha256(base_file.read_bytes()).hexdigest() == entry['sha256']
    base_hashes = {entry['sha256'] for entry in base_entries.values()}

    entries = []
    references = set()
    for job in jobs:
        filename = job['file']
        assert Path(filename).name == filename and Path(filename).suffix.lower() == '.png'
        assert job['title'] and job['prompt']
        assert job['basis'] and set(job['basis']).issubset({67, 68})
        assert job['refs']
        for ref in job['refs']:
            assert not Path(ref).is_absolute() and not PureWindowsPath(ref).is_absolute(), ref
            resolved = (ROOT / ref).resolve()
            assert resolved.is_relative_to(ROOT) and resolved.is_file(), ref
            references.add(ref)

        png = HERE / filename
        data = png.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        assert digest not in base_hashes, filename
        with Image.open(png) as image:
            image.load()
            assert image.format == 'PNG' and image.size == (1024, 1536), filename
        assert png.read_bytes() == data, filename
        entries.append({
            'number': job['number'],
            'title': job['title'],
            'file': filename,
            'width': 1024,
            'height': 1536,
            'bytes': len(data),
            'sha256': digest,
            'basis': job['basis'],
            'references': job['refs'],
            'origin': 'Built-in image_gen, 2026-11-29; five design variations based on selected concepts 67/68 and fictional project photographs',
        })
    assert len({entry['sha256'] for entry in entries}) == 5

    manifest = {
        'date': '2026-11-29',
        'status': 'Five static raster design variations 71-75, based on selected concepts 67/68; not implemented websites',
        'referenceBase': '../../..',
        'prompts': 'prompts.json',
        'entries': entries,
    }
    write_json(HERE / 'manifest.json', manifest)

    lines = [
        '# Летопись: развитие 67 и 68', '',
        'Пять отдельных растровых вариантов 71-75 на основе выбранных пользователем концептов 67 и 68. В каждом показаны главная услуги и пример страницы памяти. Генерация встроенным image_gen 29.11.2026, с использованием прежних макетов и вымышленных фотографий проекта.', '',
        'Это статичные изображения для выбора оформления. Нарисованные кнопки, навигация и вкладки не означают готовую реализацию сайта или серверных функций. Новое исследование Pinterest в эту серию не входит.', '',
        '[Точные промпты и роли референсов](prompts.json), [состав, происхождение и SHA](manifest.json), [проверка файлов и ZIP](asset-qa.json). Пути references в manifest указаны относительно корня проекта, заданного referenceBase.', '',
        '| Номер | Вариант | Основа |',
        '| --- | --- | --- |',
    ]
    for entry in entries:
        basis_links = ', '.join(
            f"[{number}. {base_entries[number]['title']}](../letopis-pinterest-new-2026-11-29/{base_entries[number]['file']})"
            for number in entry['basis']
        )
        lines.append(f"| {entry['number']} | [{entry['title']}]({entry['file']}) | {basis_links} |")

    archive_path = HERE / 'letopis-museum-portrait-five-concepts.zip'
    with ZipFile(archive_path, 'w', ZIP_STORED) as archive:
        for entry in entries:
            archive.write(HERE / entry['file'], entry['file'])
    with ZipFile(archive_path) as archive:
        assert archive.namelist() == [entry['file'] for entry in entries]
        assert archive.testzip() is None
        for entry in entries:
            assert hashlib.sha256(archive.read(entry['file'])).hexdigest() == entry['sha256']
    lines.extend(['', '[Скачать пять PNG одним ZIP](letopis-museum-portrait-five-concepts.zip).'])
    (HERE / 'README.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')

    qa = {
        'date': '2026-11-29',
        'count': 5,
        'numbers': '71-75',
        'dimensions': [1024, 1536],
        'allDecoded': True,
        'uniqueHashes': 5,
        'noDuplicateOfBasis67And68': True,
        'basisFileHashesVerified': True,
        'referencesExist': True,
        'uniqueReferenceFiles': len(references),
        'pngBytesNotWritten': True,
        'zipEntries': 5,
        'zipCrcValid': True,
        'zipEntriesMatchManifestSha': True,
        'zipBytes': archive_path.stat().st_size,
        'visualReview': 'Not performed by this preparation script; generated images require separate visual inspection.',
        'scope': 'PNG decoding, dimensions, hashes, reference paths and ZIP integrity; no browser or website behavior testing.',
    }
    write_json(HERE / 'asset-qa.json', qa)
    print(json.dumps(qa, ensure_ascii=False))


if __name__ == '__main__':
    main()
