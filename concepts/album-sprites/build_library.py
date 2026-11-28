"""Export the registered sprite library without copying source material."""

import argparse
import hashlib
import io
import json
import pathlib
import re
import stat
import struct
import zipfile


ROOT = pathlib.Path(__file__).resolve().parents[2]
UI_ROOT = pathlib.Path(__file__).resolve().parent
ASSET_ROOT = ROOT / 'assets' / 'album-sprites'
ID_PATTERN = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')
SHA_PATTERN = re.compile(r'[0-9a-f]{64}')
COLOR_PATTERN = re.compile(r'#[0-9a-fA-F]{6}')
ASSET_FIELDS = ('id', 'title', 'kind', 'tags', 'png', 'projectPath', 'width', 'height', 'bytes', 'sha256')
SET_FIELDS = ('id', 'title', 'description', 'sourceConcept', 'palette', 'assets', 'zip', 'zipBytes')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def text(value, name):
    require(isinstance(value, str) and bool(value.strip()), f'{name}: expected nonempty text')
    return value


def positive_integer(value, name):
    require(type(value) is int and value > 0, f'{name}: expected a positive integer')
    return value


def read_registered(source_root, relative):
    require(isinstance(relative, str) and '\\' not in relative, 'File paths must use forward slashes')
    path = pathlib.PurePosixPath(relative)
    require(not path.is_absolute() and all(part not in ('.', '..') for part in path.parts), f'Unsafe source path: {relative}')
    source = (source_root / path).resolve(strict=True)
    require(source.is_relative_to(source_root) and source.is_file(), f'Source escapes the sprite library: {relative}')
    return source.read_bytes()


def validate_png(raw, asset):
    require(len(raw) >= 33 and raw[:8] == b'\x89PNG\r\n\x1a\n' and raw[8:16] == b'\x00\x00\x00\rIHDR', f'Invalid PNG header: {asset["png"]}')
    width, height = struct.unpack('>II', raw[16:24])
    require((width, height) == (asset['width'], asset['height']), f'PNG dimensions differ from metadata: {asset["png"]}')
    require(len(raw) == asset['bytes'], f'PNG byte count differs from metadata: {asset["png"]}')
    require(hashlib.sha256(raw).hexdigest() == asset['sha256'], f'PNG SHA256 differs from metadata: {asset["png"]}')


def validate_zip(raw, style, generated_date):
    require(len(raw) == style['zipBytes'], f'ZIP byte count differs from metadata: {style["zip"]}')
    expected = {f'{asset["id"]}.png': asset for asset in style['assets']}
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), f'Duplicate ZIP entries: {style["zip"]}')
        require(set(names) == set(expected) | {'README.md', 'manifest.json'}, f'ZIP contains unregistered files: {style["zip"]}')
        for name, asset in expected.items():
            info = archive.getinfo(name)
            require(info.file_size == asset['bytes'], f'ZIP PNG size mismatch: {name}')
            require(hashlib.sha256(archive.read(name)).hexdigest() == asset['sha256'], f'ZIP PNG SHA256 mismatch: {name}')
        require(archive.getinfo('README.md').file_size <= 1048576, 'ZIP README is unexpectedly large')
        archive.read('README.md').decode('utf-8-sig')
        require(archive.getinfo('manifest.json').file_size <= 4194304, 'ZIP manifest is unexpectedly large')
        metadata = json.loads(archive.read('manifest.json').decode('utf-8-sig'))
        allowed = {'schemaVersion', 'generatedDate', 'id', 'title', 'description', 'sourceConcept', 'palette', 'assets'}
        require(isinstance(metadata, dict) and set(metadata) <= allowed, 'ZIP manifest contains nonpublic fields')
        require(metadata.get('schemaVersion') == 1 and metadata.get('generatedDate') == generated_date and metadata.get('id') == style['id'], 'ZIP manifest identifies a different set')
        for key in ('title', 'description', 'palette'):
            require(metadata.get(key) == style[key], f'ZIP manifest differs from the library: {key}')
        if 'sourceConcept' in metadata:
            require(metadata['sourceConcept'] == style.get('sourceConcept'), 'ZIP sourceConcept differs from the library')
        require(isinstance(metadata.get('assets'), list) and len(metadata['assets']) == len(expected), 'ZIP manifest has a different asset count')
        indexed = {}
        for asset in metadata['assets']:
            require(isinstance(asset, dict) and set(asset) <= set(ASSET_FIELDS), 'ZIP asset contains nonpublic fields')
            require(asset.get('id') not in indexed, 'Duplicate ZIP manifest asset')
            indexed[asset.get('id')] = asset
        for asset in style['assets']:
            exported = dict(asset, png=f'{asset["id"]}.png')
            require(indexed.get(asset['id']) == exported, f'ZIP asset metadata differs from the library: {asset["id"]}')


def collect_library(source_root):
    source_root = pathlib.Path(source_root).resolve(strict=True)
    manifest = json.loads(read_registered(source_root, 'manifest.json').decode('utf-8-sig'))
    require(isinstance(manifest, dict), 'Expected a manifest object')
    require(type(manifest.get('schemaVersion')) is int and manifest['schemaVersion'] == 1, 'Unsupported manifest schemaVersion')
    generated_date = text(manifest.get('generatedDate'), 'generatedDate')
    require(isinstance(manifest.get('styles'), list) and len(manifest['styles']) == 12, 'The library must register exactly 12 styles')
    require(isinstance(manifest.get('common'), dict), 'Missing common set')
    files = {}
    used_ids = set()
    public_sets = []
    for index, source in enumerate([*manifest['styles'], manifest['common']]):
        require(isinstance(source, dict), 'Expected a set object')
        style_id = source.get('id')
        require(isinstance(style_id, str) and ID_PATTERN.fullmatch(style_id) and style_id not in used_ids, 'Invalid or duplicate style id')
        require((index == 12) == (style_id == 'common'), 'The common set must have id common')
        used_ids.add(style_id)
        style = {key: source[key] for key in SET_FIELDS if key in source}
        text(style.get('title'), f'{style_id}.title')
        text(style.get('description'), f'{style_id}.description')
        if 'sourceConcept' in style:
            require(style['sourceConcept'] is None or type(style['sourceConcept']) in (str, int), f'{style_id}.sourceConcept must be a scalar')
        require(isinstance(style.get('palette'), list) and all(isinstance(color, str) and COLOR_PATTERN.fullmatch(color) for color in style['palette']), f'{style_id}.palette must contain hex colors')
        require(isinstance(style.get('assets'), list) and bool(style['assets']), f'{style_id} has no registered PNGs')
        assets = []
        asset_ids = set()
        for source_asset in style['assets']:
            require(isinstance(source_asset, dict) and all(key in source_asset for key in ASSET_FIELDS), f'{style_id}: incomplete asset metadata')
            asset = {key: source_asset[key] for key in ASSET_FIELDS}
            asset_id = asset['id']
            require(isinstance(asset_id, str) and ID_PATTERN.fullmatch(asset_id) and asset_id not in asset_ids, f'{style_id}: invalid or duplicate asset id')
            asset_ids.add(asset_id)
            text(asset['title'], f'{asset_id}.title')
            text(asset['kind'], f'{asset_id}.kind')
            require(isinstance(asset['tags'], list) and all(isinstance(tag, str) for tag in asset['tags']), f'{asset_id}.tags must be text')
            expected_path = f'png/{style_id}/{asset_id}.png'
            require(asset['png'] == expected_path and asset['projectPath'] == f'assets/album-sprites/{expected_path}', f'{asset_id}: PNG path does not match its registry id')
            for key in ('width', 'height', 'bytes'):
                positive_integer(asset[key], f'{asset_id}.{key}')
            require(isinstance(asset['sha256'], str) and SHA_PATTERN.fullmatch(asset['sha256']), f'{asset_id}: invalid SHA256')
            raw = read_registered(source_root, asset['png'])
            validate_png(raw, asset)
            files[asset['png']] = raw
            assets.append(asset)
        style['assets'] = assets
        require(style.get('zip') == f'packs/{style_id}.zip', f'{style_id}: ZIP path does not match its registry id')
        positive_integer(style.get('zipBytes'), f'{style_id}.zipBytes')
        raw = read_registered(source_root, style['zip'])
        validate_zip(raw, style, generated_date)
        files[style['zip']] = raw
        public_sets.append(style)
    require('childhood' in used_ids, 'Missing default childhood style')
    public = {'schemaVersion': 1, 'generatedDate': generated_date, 'styles': public_sets[:12], 'common': public_sets[12]}
    files['manifest.json'] = (json.dumps(public, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    for name in ('index.html', 'styles.css', 'library.js'):
        files[name] = (UI_ROOT / name).read_bytes()
    return files, public


def validate_output(output, source_root, expected_files):
    output = pathlib.Path(output).expanduser()
    require(output.is_absolute(), '--output must be an absolute path')
    for component in (output, *output.parents):
        if component.exists() or component.is_symlink():
            attributes = component.lstat()
            require(not component.is_symlink() and not (getattr(attributes, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT), 'Output path must not contain symbolic links or junctions')
    output = output.resolve()
    protected = (ROOT.resolve(), UI_ROOT.resolve(), pathlib.Path(source_root).resolve(), pathlib.Path.home().resolve())
    require(output != pathlib.Path(output.anchor), 'Refusing a filesystem root as output')
    require(all(output != path and output not in path.parents for path in protected), 'Output must not replace a source root, workspace, or home directory')
    require(not output.is_relative_to(UI_ROOT.resolve()) and not output.is_relative_to(pathlib.Path(source_root).resolve()), 'Output must not be inside source directories')
    require(not output.is_relative_to(ROOT / '.git'), 'Output must not be inside .git')
    require(not output.exists() or output.is_dir(), 'Output is not a directory')
    if output.exists():
        for existing in output.rglob('*'):
            attributes = existing.lstat()
            require(not existing.is_symlink() and not (getattr(attributes, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT), f'Output contains a symlink or junction: {existing.name}')
            if existing.is_file():
                require(existing.relative_to(output).as_posix() in expected_files, f'Output contains an unregistered file: {existing.relative_to(output).as_posix()}; use a clean output folder')
                require(attributes.st_nlink == 1, f'Output contains a hardlink: {existing.relative_to(output).as_posix()}')
    for relative in expected_files:
        target = output / pathlib.PurePosixPath(relative)
        require(target.resolve().is_relative_to(output), f'Unsafe output file: {relative}')
        require(not target.exists() or target.is_file(), f'Output file is a directory: {relative}')
        for parent in target.parents:
            if parent == output:
                break
            require(not parent.exists() or parent.is_dir(), f'Output parent is not a directory: {relative}')
    return output


def build_library(output, source_root=ASSET_ROOT):
    files, manifest = collect_library(source_root)
    output = validate_output(output, source_root, set(files))
    for relative, raw in files.items():
        target = output / pathlib.PurePosixPath(relative)
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists() or target.read_bytes() != raw:
            target.write_bytes(raw)
    return {'styles': len(manifest['styles']), 'sets': len(manifest['styles']) + 1, 'png': sum(len(style['assets']) for style in [*manifest['styles'], manifest['common']]), 'zip': len(manifest['styles']) + 1, 'files': len(files), 'bytes': sum(map(len, files.values()))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=pathlib.Path, help='Absolute path to the exported sprite-library folder')
    args = parser.parse_args()
    try:
        summary = build_library(args.output)
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile, RuntimeError) as error:
        parser.exit(1, f'Library export failed: {error}\n')
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__':
    main()
