import hashlib
import io
import json
from pathlib import Path

from PIL import Image


DESTINATION = Path(__file__).resolve().parent
ROOT = DESTINATION.parents[1]
SOURCES = ROOT / 'assets/album-sprites/source-sheets'
DECOR = DESTINATION / 'assets/decor'
STYLES = ('childhood', 'cutout-home', 'starry-childhood', 'little-treasures')
SIZE = (1536, 1024)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def main():
    prepared = []
    for style in STYLES:
        source = SOURCES / f'{style}.png'
        original = source.read_bytes()
        with Image.open(io.BytesIO(original)) as image:
            image.load()
            if image.format != 'PNG' or image.mode != 'RGBA' or image.size != SIZE:
                raise ValueError(f'Expected a full 1536x1024 RGBA PNG: {source.name}')
            alpha = image.getchannel('A').tobytes()
            encoded = io.BytesIO()
            image.save(encoded, 'WEBP', quality=88, method=6, exact=True)
        raw = encoded.getvalue()
        with Image.open(io.BytesIO(raw)) as decoded:
            decoded.load()
            if decoded.format != 'WEBP' or decoded.mode != 'RGBA' or decoded.size != SIZE:
                raise ValueError(f'WebP decode or dimensions failed: {style}')
            if decoded.getchannel('A').tobytes() != alpha:
                raise ValueError(f'WebP alpha changed: {style}')
        output = DECOR / f'{style}.webp'
        entry = {
            'id': style,
            'source': source.relative_to(ROOT).as_posix(),
            'source_sha256': digest(original),
            'source_bytes': len(original),
            'file': output.relative_to(DESTINATION).as_posix(),
            'sha256': digest(raw),
            'bytes': len(raw),
            'width': SIZE[0],
            'height': SIZE[1],
            'alpha_sha256': digest(alpha),
            'alpha_preserved': True,
        }
        prepared.append((source, output, raw, entry))

    for source, _, _, entry in prepared:
        if digest(source.read_bytes()) != entry['source_sha256']:
            raise ValueError(f'Source changed while encoding: {source.name}')
    DECOR.mkdir(parents=True, exist_ok=True)
    for _, output, raw, entry in prepared:
        output.write_bytes(raw)
        if digest(output.read_bytes()) != entry['sha256']:
            raise ValueError(f'Written WebP hash mismatch: {output.name}')
    manifest = {
        'version': 1,
        'provenance': 'Existing project design sprites; fictional craft artwork. No new image generation or source metadata changes.',
        'source_paths_relative_to': 'repository-root',
        'output_paths_relative_to': 'concepts/online-albums',
        'encoding': {'format': 'WebP', 'quality': 88, 'method': 6, 'resize': False, 'crop': False, 'matte': False},
        'grid': {'columns': 3, 'rows': 2, 'cell_width': 512, 'cell_height': 512, 'order': 'row-major'},
        'sheets': [entry for _, _, _, entry in prepared],
    }
    (DESTINATION / 'decor-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for source, _, _, entry in prepared:
        if digest(source.read_bytes()) != entry['source_sha256']:
            raise ValueError(f'Source changed after writing outputs: {source.name}')
        print(f"{entry['file']}: {entry['bytes']} bytes; SHA256 {entry['sha256']}")
    print('Verified 4 full-size sheets: decoded WebP, byte-identical alpha, unchanged source SHA256.')


if __name__ == '__main__':
    main()
