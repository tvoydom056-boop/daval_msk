"""Prepare five-spread books; preserve accepted first spreads and original PNG bytes."""

import argparse
from collections import Counter
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

from PIL import Image

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[2]
PAGES = ROOT / 'assets/book-pages-20261129'
RETRO = ROOT / 'assets/retro-collage-20261129'
ACCEPTED = ROOT / 'assets/art-20261129/accepted-spreads.json'
DATA = ROOT / 'book-pages.js'
OUTPUT = ROOT / 'assets-manifest.json'
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')
SIZES = [('full', (1440, 960), 86), ('small', (600, 400), 80)]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inside(path):
    resolved = path.resolve()
    if not resolved.is_relative_to(REPO):
        raise ValueError('Path escapes repository')
    return resolved


def relative(path):
    return inside(path).relative_to(REPO).as_posix()


def safe_path(base, value):
    if not isinstance(value, str) or ':' in value or '\\' in value:
        raise ValueError('Asset paths must be relative')
    part = PurePosixPath(value)
    if part.is_absolute() or '..' in part.parts:
        raise ValueError('Asset path escapes its collection')
    path = inside(base / part)
    if not path.is_relative_to(base.resolve()):
        raise ValueError('Asset outside collection')
    return path


def describe(path, data=None, size=None):
    data = inside(path).read_bytes() if data is None else data
    record = {'projectPath': relative(path), 'bytes': len(data), 'sha256': sha(data)}
    if size:
        record.update(src=inside(path).relative_to(ROOT).as_posix(), width=size[0], height=size[1])
    return record


def write_changed(path, data):
    path = inside(path)
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + '.tmp')
    if temporary.is_symlink():
        raise ValueError('Output temporary symlink is not supported')
    temporary.write_bytes(data)
    temporary.replace(path)


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def base_concepts(node):
    code = """import {pathToFileURL} from 'node:url';
const {baseConcepts,families}=await import(pathToFileURL(process.argv[1]).href);
process.stdout.write(JSON.stringify({baseConcepts,families}));"""
    result = subprocess.run([node, '--input-type=module', '--eval', code, str(ROOT / 'concepts.js')],
                            cwd=REPO, capture_output=True, text=True, encoding='utf-8', check=False)
    if result.returncode:
        raise ValueError('Cannot import base concepts: ' + result.stderr.strip())
    data = json.loads(result.stdout)
    books = data['baseConcepts']
    if len(books) != 30 or len({book['id'] for book in books}) != 30:
        raise ValueError('Expected the30 accepted base albums')
    if sorted(Counter(book['family'] for book in books).values()) != [5] * 6:
        raise ValueError('Accepted six families must remain6x5')
    return books, data['families']


def artwork(full, small, alt):
    return {'full': full['src'], 'small': small['src'], 'width': full['width'], 'height': full['height'], 'alt': alt}


def verify_preserved(record):
    for key in ['source', 'full', 'small']:
        item = record[key]
        path = safe_path(REPO, item['projectPath'])
        raw = path.read_bytes()
        if len(raw) != item['bytes'] or sha(raw) != item['sha256']:
            raise ValueError('Accepted first spread changed: ' + item['projectPath'])
        with Image.open(io.BytesIO(raw)) as image:
            image.load()
            if image.size != (item['width'], item['height']):
                raise ValueError('Accepted first-spread dimensions changed')


def prepare_image(entry, folder, prompt_file):
    identity = entry['id']
    if not SLUG.fullmatch(entry['albumId']) or identity != f"{entry['albumId']}--{entry['page']:02d}":
        raise ValueError('Unsafe or inconsistent page ID')
    if entry['source'] != f'originals/{identity}.png':
        raise ValueError('Unexpected original path: ' + identity)
    for key in ['title', 'note', 'alt', 'prompt', 'tool']:
        if not isinstance(entry.get(key), str) or not entry[key].strip():
            raise ValueError('Missing page metadata: ' + identity + '/' + key)
    if entry.get('fictional_people') is not True or not isinstance(entry.get('references'), list):
        raise ValueError('Missing generation provenance: ' + identity)
    source = safe_path(folder, entry['source'])
    raw = source.read_bytes()
    if not isinstance(entry.get('sourceSha256'), str) or entry['sourceSha256'] != sha(raw):
        raise ValueError('Accepted original differs from reviewed source: ' + identity)
    with Image.open(io.BytesIO(raw)) as image:
        image.load()
        if image.format != 'PNG' or image.mode not in ['RGB', 'RGBA'] or image.width * 2 != image.height * 3:
            raise ValueError('Expected an RGB/RGBA whole3:2 PNG: ' + identity)
        outputs = {'source': describe(source, raw, image.size)}
        for kind, size, quality in SIZES:
            target = folder / kind / (identity + '.webp')
            encoded = io.BytesIO()
            image.resize(size, Image.Resampling.LANCZOS).save(encoded, 'WEBP', quality=quality, method=6)
            data = encoded.getvalue()
            with Image.open(io.BytesIO(data)) as check:
                check.load()
                if check.size != size or check.format != 'WEBP':
                    raise ValueError('Invalid encoded page: ' + identity)
            write_changed(target, data)
            outputs[kind] = describe(target, data, size)
    if sha(source.read_bytes()) != outputs['source']['sha256']:
        raise ValueError('Original changed during preparation: ' + identity)
    return {'id': identity, 'albumId': entry['albumId'], 'page': entry['page'], 'title': entry['title'],
            'note': entry['note'], 'alt': entry['alt'], **outputs,
            'provenance': {'tool': entry['tool'], 'fictional_people': True, 'references': entry['references'],
                           'promptRef': {'projectPath': relative(prompt_file), 'entryId': identity,
                                         'entrySha256': sha(json.dumps(entry, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8'))}}}


def prepare(node, partial, extra_count):
    books, families = base_concepts(node)
    original_records = read_json(ACCEPTED)['artworks']
    first = {entry['id']: entry for entry in original_records}
    if set(first) != {book['id'] for book in books}:
        raise ValueError('First-spread catalog differs from accepted30IDs')
    sources = [ROOT / 'concepts.js', ACCEPTED]
    prompts = {}
    for file in sorted((PAGES / 'prompts').glob('*.json')):
        sources.append(file)
        for entry in read_json(file)['entries']:
            if entry['id'] in prompts:
                raise ValueError('Duplicate prompt page: ' + entry['id'])
            prompts[entry['id']] = (entry, PAGES, file)
    retro_file, retro_prompts = RETRO / 'albums.json', RETRO / 'prompts.json'
    extra = read_json(retro_file)['albums'] if retro_file.is_file() else []
    if retro_file.is_file():
        sources.append(retro_file)
    if retro_prompts.is_file():
        sources.append(retro_prompts)
        for entry in read_json(retro_prompts)['entries']:
            if entry['id'] in prompts:
                raise ValueError('Duplicate retro prompt page')
            prompts[entry['id']] = (entry, RETRO, retro_prompts)
    if len(extra) not in [0, extra_count] or (not partial and len(extra) != extra_count):
        raise ValueError(f'Expected{extra_count} new album metadata records')
    all_books = books + extra
    ids = [book['id'] for book in all_books]
    if len(set(ids)) != len(ids) or any(not SLUG.fullmatch(identity) for identity in ids):
        raise ValueError('Duplicate or unsafe album ID')
    valid_pages = {f'{identity}--{page:02d}' for identity in ids for page in range(1, 6)}
    if set(prompts) - valid_pages:
        raise ValueError('Unknown prompt page IDs')
    before = [describe(path) for path in sources]
    albums, missing, ready, extra_data, page_data = [], [], [], [], {}
    for book in all_books:
        spreads, ui_spreads = [], []
        for page in range(1, 6):
            identity = f"{book['id']}--{page:02d}"
            if page == 1 and book['id'] in first:
                existing = first[book['id']]
                verify_preserved(existing)
                item = {'id': identity, 'albumId': book['id'], 'page': 1, 'title': book['title'],
                        'note': book['note'], 'alt': book['artwork']['alt'],
                        **{key: existing[key] for key in ['source', 'full', 'small', 'provenance']}}
            elif identity in prompts:
                entry, folder, prompt_file = prompts[identity]
                accepted = entry.get('accepted') is True
                if not accepted or not safe_path(folder, entry['source']).is_file():
                    missing.append({'albumId': book['id'], 'page': page, 'id': identity, 'reason': 'not-accepted' if not accepted else 'missing-PNG'})
                    continue
                item = prepare_image(entry, folder, prompt_file)
            else:
                missing.append({'albumId': book['id'], 'page': page, 'id': identity, 'reason': 'missing-prompt'})
                continue
            spreads.append(item)
            ready.append(item)
            ui_spreads.append({'id': identity, 'title': item['title'], 'note': item['note'],
                               'artwork': artwork(item['full'], item['small'], item['alt'])})
        prefix = []
        for index, spread in enumerate(ui_spreads, start=1):
            if spread['id'] != f"{book['id']}--{index:02d}":
                break
            prefix.append(spread)
        page_data[book['id']] = prefix
        albums.append({'id': book['id'], 'title': book['title'], 'family': book['family'],
                       'series': book.get('series', 'warm'), 'expectedSpreadCount': 5,
                       'readySpreadCount': len(spreads), 'spreads': spreads})
        if book['id'] not in first and prefix:
            metadata = {key: book[key] for key in ['id', 'title', 'family', 'series', 'cover', 'left', 'accent', 'ink', 'note']}
            metadata['artwork'] = prefix[0]['artwork']
            if 'pageBounds' in book:
                bounds = book['pageBounds']
                if not all(isinstance(bounds.get(key), (int, float)) and 0 <= bounds[key] <= 1 for key in ['left', 'top', 'right', 'bottom', 'gutter']):
                    raise ValueError('Invalid leaf geometry: ' + book['id'])
                if not (bounds['left'] < bounds['gutter'] < bounds['right'] and bounds['top'] < bounds['bottom']):
                    raise ValueError('Inverted leaf geometry: ' + book['id'])
                metadata['pageBounds'] = bounds
            extra_data.append(metadata)
    if not extra and extra_count:
        missing.append({'albumId': None, 'page': None, 'reason': f'missing{extra_count} new album metadata records'})
    if len({item['source']['sha256'] for item in ready}) != len(ready):
        raise ValueError('Repeated whole-spread PNG bytes')
    if missing and not partial:
        raise ValueError(f'Incomplete books: {len(missing)} missing/unaccepted pages; --partial is preview only')
    if [describe(path) for path in sources] != before:
        raise ValueError('Page metadata changed during preparation')
    generated = '// Generated by prepare_books.py. Only accepted and available spreads are included.\n'
    generated += 'export const additionalSpreads = ' + json.dumps(page_data, ensure_ascii=False, indent=2) + ';\n'
    generated += 'export const additionalAlbums = ' + json.dumps(extra_data, ensure_ascii=False, indent=2) + ';\n'
    write_changed(DATA, generated.encode('utf-8'))
    expected = 30 + extra_count
    counts = Counter(book['family'] for book in all_books)
    return {'schemaVersion': 3, 'mode': 'partial' if missing else 'complete', 'complete': not missing,
            'expectedAlbumCount': expected, 'expectedSpreadCount': expected * 5,
            'availableAlbumCount': 30 + len(extra_data), 'readyAlbumCount': sum(len(book['spreads']) == 5 for book in albums),
            'readySpreadCount': len(ready), 'missing': missing,
            'generator': relative(Path(__file__)), 'sources': before + [describe(DATA)],
            'families': [{'id': family['id'], 'title': family['title'], 'count': counts[family['id']]} for family in families],
            'albums': albums}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--node', default='node')
    parser.add_argument('--partial', action='store_true', help='Explicit preview with only accepted, available pages')
    parser.add_argument('--extra-count', type=int, default=10, help='Number of extra collage albums; user clarified10')
    args = parser.parse_args()
    if args.extra_count < 0:
        parser.error('extra-count must be non-negative')
    try:
        manifest = prepare(args.node, args.partial, args.extra_count)
        write_changed(OUTPUT, (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f'Cannot prepare books: {error}\n')
    print(f"Prepared{manifest['readySpreadCount']}/{manifest['expectedSpreadCount']} spreads; complete albums{manifest['readyAlbumCount']}/{manifest['expectedAlbumCount']}; mode={manifest['mode']}; originals preserved")


if __name__ == '__main__':
    main()
