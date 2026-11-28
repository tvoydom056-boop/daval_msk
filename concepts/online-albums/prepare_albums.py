import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image, ImageOps


DESTINATION = Path(__file__).resolve().parent
ROOT = DESTINATION.parents[1]
ALBUMS = DESTINATION / 'assets/albums'
REFERENCES = ROOT / 'output/album-warm/design-studies-2026-11-28'
EXISTING = {
    'sunny': ['21-sunny-childhood.png', '22-little-discoveries.png', '23-watercolour-days.png'],
    'home': ['24-courtyard-summer.png', '25-home-movie.png', '26-paper-relatives.png'],
    'night': ['27-under-one-sky.png', '28-patchwork-sky.png', '29-sun-on-blue.png'],
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    entries = []
    for theme, references in EXISTING.items():
        for number in range(1, 6):
            generated = number > 3
            if generated:
                source = ALBUMS / f'originals/generated/{theme}-{number:02}.png'
                origin = 'OpenAI built-in imagegen; new sibling composition from the selected local concept'
            else:
                source = ALBUMS / f'originals/reference/{theme}-{number:02}.png'
                if not source.exists():
                    source.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(REFERENCES / references[number - 1], source)
                origin = str((REFERENCES / references[number - 1]).relative_to(ROOT)).replace('\\', '/')
            if not source.is_file():
                raise FileNotFoundError(f'Missing album original: {source.relative_to(ROOT)}')
            before = digest(source)
            with Image.open(source) as original:
                image = ImageOps.exif_transpose(original).convert('RGB')
                if abs(image.width / image.height - 1.5) > 0.005:
                    raise ValueError(f'Expected a whole 3:2 book: {source.name}, got {image.size}')
                source_size = list(image.size)
            outputs = []
            for suffix, size, quality in [('', (1440, 960), 86), ('-small', (600, 400), 80)]:
                output = ALBUMS / theme / f'{number:02}{suffix}.webp'
                output.parent.mkdir(parents=True, exist_ok=True)
                image.resize(size, Image.Resampling.LANCZOS).save(output, 'WEBP', quality=quality, method=6)
                with Image.open(output) as decoded:
                    decoded.load()
                    assert decoded.size == size and decoded.format == 'WEBP'
                outputs.append({'file': output.relative_to(DESTINATION).as_posix(), 'width': size[0], 'height': size[1], 'bytes': output.stat().st_size, 'sha256': digest(output)})
            assert before == digest(source), source.name
            entries.append({'id': f'{theme}-{number}', 'theme': theme, 'page': number, 'source': source.relative_to(DESTINATION).as_posix(), 'origin': origin, 'generated_for_this_task': generated, 'source_size': source_size, 'source_sha256': before, 'outputs': outputs})
    assert len(entries) == 15
    assert len({entry['source_sha256'] for entry in entries}) == 15
    manifest = {'version': 1, 'fictional_people': True, 'page_unit': 'One whole illustrated spread is one viewer page; mobile leaves do not add pages.', 'themes': ['sunny', 'home', 'night'], 'pages_per_album': 5, 'pages': entries}
    (DESTINATION / 'album-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Prepared 3 albums x 5 unique pages, 30 verified WebP outputs. All originals unchanged.')


if __name__ == '__main__':
    main()
