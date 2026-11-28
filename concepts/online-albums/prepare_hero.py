import hashlib
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'assets/hero/night-clean.png'


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def main():
    original = digest(SOURCE)
    outputs = []
    with Image.open(SOURCE) as image:
        image.load()
        if image.size != (1536, 1024):
            raise ValueError('Hero clean plate must remain 1536x1024')
        for name, size, quality in [('night-clean.webp', (1440, 960), 88), ('night-clean-small.webp', (600, 400), 82)]:
            file = SOURCE.parent / name
            image.convert('RGB').resize(size, Image.Resampling.LANCZOS).save(file, 'WEBP', quality=quality, method=6)
            with Image.open(file) as decoded:
                decoded.load()
                if decoded.size != size:
                    raise ValueError('Hero output dimensions changed')
            outputs.append({'file': file.relative_to(ROOT).as_posix(), 'width': size[0], 'height': size[1], 'bytes': file.stat().st_size, 'sha256': digest(file)})
    if digest(SOURCE) != original:
        raise ValueError('Original clean plate changed')
    manifest = {'version': 1, 'scope': 'Night hero only; original fifteen reader pages unchanged.', 'source': SOURCE.relative_to(ROOT).as_posix(), 'source_sha256': original, 'size': [1536, 1024], 'outputs': outputs, 'prompt': 'assets/hero/prompt.json', 'overlay': {'coordinate_system': [1536, 1024], 'red_star_source': '../../assets/album-sprites/png/starry-childhood/red-star.png', 'red_star_centres': [[618.5, 293], [683, 550]], 'cream_star_centre': [668.5, 398], 'underline_region': [452, 169, 655, 218]}}
    (ROOT / 'hero-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Prepared two hero WebP sizes; source unchanged, original reader assets untouched.')


if __name__ == '__main__':
    main()
