"""Split registered 3x2 sprite sheets and package transparent PNGs with Pillow.

Partial runs prepare PNG/ZIP files only. Run without filters, or use --available
once every sheet exists, to write the complete public manifest.
"""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import sys
import tempfile
from datetime import date
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from PIL import Image, ImageDraw, ImageOps, UnidentifiedImageError


LIBRARY = Path(__file__).resolve().parent
ROOT = LIBRARY.parents[1]
ALPHA_THRESHOLD = 16
PADDING = 16
STYLE_COUNT = 12
COMMON_COUNT = 15
ID_PATTERN = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_-]*\Z")
COLOR_PATTERN = re.compile(r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\Z")
WINDOWS_RESERVED = {"CON", "PRN", "AUX", "NUL"} | {
    f"{prefix}{number}" for prefix in ("COM", "LPT") for number in range(1, 10)
}


class SpriteError(ValueError):
    pass


def text(value, label):
    if not isinstance(value, str) or not value.strip() or "\x00" in value:
        raise SpriteError(f"{label}: expected a non-empty string")
    return value


def identifier(value, label):
    text(value, label)
    if not ID_PATTERN.fullmatch(value) or value.upper() in WINDOWS_RESERVED:
        raise SpriteError(f"{label}: unsafe identifier {value!r}")
    return value


def relative_path(value, label):
    text(value, label)
    path = PurePosixPath(value)
    if ("\\" in value or ":" in value or path.is_absolute()
            or PureWindowsPath(value).drive or ".." in path.parts
            or path.as_posix() in (".", "")):
        raise SpriteError(f"{label}: expected a safe repository-relative path")
    return path


def resolve_inside(base, relative, label, require_file=True):
    relative = relative_path(relative, label)
    target = (base / Path(*relative.parts)).resolve()
    if not target.is_relative_to(ROOT):
        raise SpriteError(f"{label}: path or symlink escapes the repository")
    if require_file and not target.is_file():
        raise SpriteError(f"{label}: file does not exist: {relative.as_posix()}")
    return target


def output_path(relative):
    relative = relative_path(relative, "Output")
    target = LIBRARY / Path(*relative.parts)
    resolved = target.resolve()
    if not resolved.is_relative_to(LIBRARY) or not resolved.is_relative_to(ROOT):
        raise SpriteError("Output path or symlink escapes the sprite library")
    current = LIBRARY
    for part in relative.parts:
        current = current / part
        if current.is_symlink():
            raise SpriteError(f"Output must not follow a symlink: {relative}")
    return target


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def json_bytes(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def sheet_paths(pack):
    paths = pack.get("sheets", [pack.get("sheet")])
    if not isinstance(paths, list) or not paths:
        raise SpriteError(f"{pack['id']}.sheets: expected a non-empty list")
    if paths[0] != pack.get("sheet"):
        raise SpriteError(f"{pack['id']}.sheets: first entry must match the original sheet")
    seen = set()
    for value in paths:
        path = relative_path(value, f"{pack['id']}.sheet")
        if path.parent != PurePosixPath("source-sheets") or path.suffix.lower() != ".png":
            raise SpriteError(f"{pack['id']}.sheet: expected source-sheets/<name>.png")
        if path.as_posix().casefold() in seen:
            raise SpriteError(f"{pack['id']}.sheets: duplicate source sheet")
        seen.add(path.as_posix().casefold())
    return paths


def validate_pack(pack, is_common=False):
    label = "common" if is_common else "style"
    if not isinstance(pack, dict):
        raise SpriteError(f"{label}: expected an object")
    pack_id = identifier(pack.get("id"), f"{label}.id")
    if (is_common and pack_id != "common") or (not is_common and pack_id == "common"):
        raise SpriteError("The common identifier is reserved for the common pack")
    for field in ("title", "description"):
        text(pack.get(field), f"{pack_id}.{field}")
    palette = pack.get("palette")
    if not isinstance(palette, list) or any(
            not isinstance(color, str) or not COLOR_PATTERN.fullmatch(color)
            for color in palette):
        raise SpriteError(f"{pack_id}.palette: expected a list of hex colors")
    if not is_common:
        concept = pack.get("sourceConcept")
        if isinstance(concept, str):
            relative_path(concept, f"{pack_id}.sourceConcept")
        elif type(concept) is not int:
            raise SpriteError(f"{pack_id}.sourceConcept: expected a number or relative reference")
        sheets = sheet_paths(pack)
    assets = pack.get("assets")
    expected = COMMON_COUNT if is_common else len(sheets) * 6
    if not isinstance(assets, list) or len(assets) != expected:
        raise SpriteError(f"{pack_id}: expected exactly {expected} registered assets")
    asset_ids = set()
    cells = set()
    for asset in assets:
        if not isinstance(asset, dict):
            raise SpriteError(f"{pack_id}: each asset must be an object")
        asset_id = identifier(asset.get("id"), f"{pack_id}.asset.id")
        if asset_id.casefold() in asset_ids:
            raise SpriteError(f"{pack_id}: duplicate asset identifier {asset_id}")
        asset_ids.add(asset_id.casefold())
        for field in ("title", "kind"):
            text(asset.get(field), f"{pack_id}/{asset_id}.{field}")
        tags = asset.get("tags")
        if not isinstance(tags, list) or any(not isinstance(tag, str) or not tag.strip() for tag in tags):
            raise SpriteError(f"{pack_id}/{asset_id}.tags: expected a list of strings")
        if is_common:
            source = relative_path(asset.get("source"), f"common/{asset_id}.source")
            if source.suffix.lower() != ".png":
                raise SpriteError(f"common/{asset_id}: the original must be PNG")
        else:
            sheet_index = asset.get("sheet", 0)
            if type(sheet_index) is not int or sheet_index not in range(len(sheets)):
                raise SpriteError(f"{pack_id}/{asset_id}.sheet: expected an integer from 0 to {len(sheets) - 1}")
            cell = asset.get("cell")
            if type(cell) is not int or cell not in range(6):
                raise SpriteError(f"{pack_id}/{asset_id}.cell: expected an integer from 0 to 5")
            pair = (sheet_index, cell)
            if pair in cells:
                raise SpriteError(f"{pack_id}: duplicate sheet/cell pair {pair}")
            cells.add(pair)
    if not is_common and cells != {(index, cell) for index in range(len(sheets)) for cell in range(6)}:
        raise SpriteError(f"{pack_id}: every sheet must register cells 0-5 exactly once")


def load_registry(path):
    path = path.resolve()
    if not path.is_relative_to(ROOT) or not path.is_file():
        raise SpriteError("Registry must be an existing file inside the repository")
    try:
        registry = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise SpriteError(f"Cannot read registry {path.name}: {error}") from error
    if (not isinstance(registry, dict) or type(registry.get("schemaVersion")) is not int
            or registry["schemaVersion"] != 1):
        raise SpriteError("Registry schemaVersion must be 1")
    try:
        generated_date = date.fromisoformat(registry.get("generatedDate", ""))
    except (TypeError, ValueError) as error:
        raise SpriteError("generatedDate must be an ISO date, YYYY-MM-DD") from error
    if not 1980 <= generated_date.year <= 2107:
        raise SpriteError("generatedDate is outside the ZIP timestamp range")
    styles = registry.get("styles")
    if not isinstance(styles, list) or len(styles) != STYLE_COUNT:
        raise SpriteError(f"Registry must contain exactly {STYLE_COUNT} styles")
    seen = set()
    for style in styles:
        validate_pack(style)
        if style["id"].casefold() in seen:
            raise SpriteError(f"Duplicate style identifier: {style['id']}")
        seen.add(style["id"].casefold())
    validate_pack(registry.get("common"), is_common=True)
    return registry, generated_date


def load_png(path, label):
    raw = path.read_bytes()
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format != "PNG" or not (
                    "A" in source.getbands() or "transparency" in source.info):
                raise SpriteError(f"{label}: expected a PNG with a real alpha channel")
            source.load()
            image = source.convert("RGBA")
    except (UnidentifiedImageError, OSError) as error:
        raise SpriteError(f"{label}: cannot decode PNG: {error}") from error
    return image, digest(raw)


def check_frame_window(alpha, bounds, label):
    mask = alpha.crop(bounds).point(lambda value: 0 if value < ALPHA_THRESHOLD else 255)
    mask = ImageOps.expand(mask, border=1, fill=0)
    ImageDraw.floodfill(mask, (0, 0), 128)
    transparent_inside = mask.histogram()[0]
    if transparent_inside < max(64, (mask.width - 2) * (mask.height - 2) * 0.02):
        raise SpriteError(f"{label}: registered frame has no transparent interior window")


def crop_png(image, label, kind):
    alpha = image.getchannel("A")
    if alpha.getextrema()[0] != 0:
        raise SpriteError(f"{label}: no fully transparent background pixels")
    bounds = alpha.point(lambda value: 255 if value >= ALPHA_THRESHOLD else 0).getbbox()
    if bounds is None:
        raise SpriteError(f"{label}: empty cell, no alpha >= {ALPHA_THRESHOLD}")
    left, top, right, bottom = bounds
    if left == 0 or top == 0 or right == image.width or bottom == image.height:
        raise SpriteError(f"{label}: significant alpha touches the cell/source boundary; rejected")
    frame_kinds = {"frame", "photo-frame", "mat", "passepartout", "рамка", "паспарту"}
    if kind.casefold() in frame_kinds:
        check_frame_window(alpha, bounds, label)
    # Pillow pads an out-of-bounds RGBA crop transparently. Existing pixels and
    # their alpha are preserved; no resizing, recoloring or background removal.
    result = image.crop((left - PADDING, top - PADDING, right + PADDING, bottom + PADDING))
    buffer = io.BytesIO()
    result.save(buffer, format="PNG", compress_level=9)
    return buffer.getvalue(), result.size


def prepare_pack(pack, generated_date, is_common=False):
    assets = pack["assets"] if is_common else sorted(
        pack["assets"], key=lambda asset: (asset.get("sheet", 0), asset["cell"]))
    prepared = []
    source_hashes = {}
    sheets = []
    try:
        if not is_common:
            for relative in sheet_paths(pack):
                path = resolve_inside(LIBRARY, relative, f"{pack['id']} sheet")
                sheet, source_hashes[path] = load_png(path, f"{pack['id']} sheet")
                sheets.append(sheet)
        for asset in assets:
            label = f"{pack['id']}/{asset['id']}"
            if is_common:
                path = resolve_inside(ROOT, asset["source"], f"{label} source")
                for generated in (LIBRARY / "png", LIBRARY / "packs"):
                    if path.is_relative_to(generated.resolve()):
                        raise SpriteError(f"{label}: common source must not point into generated outputs")
                image, source_hashes[path] = load_png(path, label)
            else:
                sheet = sheets[asset.get("sheet", 0)]
                column, row = asset["cell"] % 3, asset["cell"] // 3
                image = sheet.crop((column * sheet.width // 3, row * sheet.height // 2,
                                    (column + 1) * sheet.width // 3, (row + 1) * sheet.height // 2))
            try:
                raw, (width, height) = crop_png(image, label, asset["kind"])
            finally:
                image.close()
            relative = f"png/{pack['id']}/{asset['id']}.png"
            output_path(relative)
            record = {key: asset[key] for key in ("id", "title", "kind", "tags")}
            record.update(png=relative, projectPath=f"assets/album-sprites/{relative}",
                          width=width, height=height, bytes=len(raw), sha256=digest(raw))
            prepared.append((record, raw))
    finally:
        for sheet in sheets:
            sheet.close()
    record = {key: pack[key] for key in ("id", "title", "description", "palette")}
    record["sourceConcept"] = pack.get("sourceConcept")
    record["assets"] = [asset for asset, _ in prepared]
    archive = make_archive(record, prepared, generated_date)
    record.update(zip=f"packs/{pack['id']}.zip", zipBytes=len(archive))
    output_path(record["zip"])
    return record, prepared, archive, source_hashes


def make_archive(pack, prepared, generated_date):
    metadata = {"schemaVersion": 1, "generatedDate": generated_date.isoformat(), **pack}
    metadata["assets"] = [{**asset, "png": f"{asset['id']}.png"} for asset, _ in prepared]
    readme = (f"{pack['title']}\n\n{pack['description']}\n\n"
              "Прозрачные PNG для повторного использования в альбомах.\n"
              "Фон просмотра не записан в изображения.\n"
              "Размеры, SHA-256 и относительные пути проекта указаны в manifest.json.\n")
    buffer = io.BytesIO()
    timestamp = (generated_date.year, generated_date.month, generated_date.day, 0, 0, 0)
    with ZipFile(buffer, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        files = [(f"{asset['id']}.png", raw) for asset, raw in prepared]
        files += [("README.md", readme.encode("utf-8")), ("manifest.json", json_bytes(metadata))]
        for name, raw in files:
            info = ZipInfo(name, date_time=timestamp)
            info.create_system = 3
            info.external_attr = 0o644 << 16
            archive.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=9)
    return buffer.getvalue()


def write_atomic(relative, raw):
    target = output_path(relative)
    if target.is_file() and target.read_bytes() == raw:
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, prefix=f".{target.name}.",
                                         suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(raw)
        os.replace(temporary, target)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--registry", type=Path, default=LIBRARY / "pack-sources.json")
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--styles", nargs="+", metavar="ID", help="Prepare selected styles plus common; IDs may also be comma-separated")
    selection.add_argument("--available", action="store_true", help="Prepare styles whose sheets all exist, plus common; write manifest only when all 12 styles are prepared")
    args = parser.parse_args(argv)
    registry, generated_date = load_registry(args.registry)
    requested = {part for token in args.styles for part in token.split(",")} if args.styles else None
    known = {style["id"] for style in registry["styles"]}
    if requested is not None and requested - known:
        raise SpriteError("Unknown style IDs: " + ", ".join(sorted(requested - known)))
    styles = []
    missing = []
    for style in registry["styles"]:
        if requested is not None and style["id"] not in requested:
            continue
        missing_sheets = [relative for relative in sheet_paths(style)
                          if not resolve_inside(LIBRARY, relative, f"{style['id']} sheet", require_file=False).is_file()]
        if not missing_sheets:
            styles.append(style)
        elif not args.available:
            missing.extend(f"{style['id']}: {relative}" for relative in missing_sheets)
    if missing:
        raise SpriteError("Missing sprite sheets: " + "; ".join(missing) + ". Use --available for a partial build.")
    full = len(styles) == STYLE_COUNT
    if not full and output_path("manifest.json").exists():
        raise SpriteError("A complete manifest already exists. Use a full build to avoid stale manifest hashes after a partial update.")
    # Validate every selected cell and common source before replacing any output.
    prepared_packs = [prepare_pack(style, generated_date) for style in styles]
    prepared_common = prepare_pack(registry["common"], generated_date, is_common=True)
    all_packs = prepared_packs + [prepared_common]
    sources = {}
    for _, _, _, hashes in all_packs:
        sources.update(hashes)
    for path, expected in sources.items():
        if digest(path.read_bytes()) != expected:
            raise SpriteError(f"Source changed during preparation: {path.relative_to(ROOT).as_posix()}")
    for record, assets, archive, _ in all_packs:
        for asset, raw in assets:
            write_atomic(asset["png"], raw)
        write_atomic(record["zip"], archive)
    for path, expected in sources.items():
        if digest(path.read_bytes()) != expected:
            raise SpriteError(f"Source changed during preparation: {path.relative_to(ROOT).as_posix()}")
    if full:
        manifest = {"schemaVersion": 1, "generatedDate": generated_date.isoformat(),
                    "styles": [pack[0] for pack in prepared_packs], "common": prepared_common[0]}
        write_atomic("manifest.json", json_bytes(manifest))
    print(json.dumps({"preparedStyles": [style["id"] for style in styles],
                      "styleAssets": sum(len(pack[0]["assets"]) for pack in prepared_packs), "commonAssets": COMMON_COUNT,
                      "manifest": "written" if full else "not written - partial build"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (SpriteError, OSError) as error:
        print(f"prepare_sprites: {error}", file=sys.stderr)
        sys.exit(1)
