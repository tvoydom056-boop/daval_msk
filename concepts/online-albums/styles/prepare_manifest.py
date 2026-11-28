"""Register existing photo and sprite assets referenced by the 30-style atlas."""

import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import subprocess

from PIL import Image


ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[2]
CONCEPTS = ROOT / "concepts.js"
OUTPUT = ROOT / "assets-manifest.json"
MEDIA = REPO / "concepts/online-albums/media-manifest.json"
SPRITES = REPO / "assets/album-sprites/manifest.json"
FAMILIES = {"fabric", "archive", "garden", "travel", "childhood", "celebrations"}
LAYOUTS = {
    "portrait", "gallery", "pocket", "editorial", "window", "quilt",
    "botanical", "postcard", "panorama", "recipe", "constellation", "celebration",
}
MATERIALS = {"linen", "gingham", "kraft", "archive", "botanical", "blue", "notebook", "felt", "velvet"}


def project_path(value):
    if not isinstance(value, str) or "\\" in value:
        raise ValueError("Asset paths must be relative POSIX paths")
    relative = PurePosixPath(value)
    if relative.is_absolute() or ".." in relative.parts or ":" in value:
        raise ValueError(f"Unsafe project path: {value}")
    resolved = (REPO / relative).resolve(strict=True)
    if not resolved.is_relative_to(REPO) or not resolved.is_file():
        raise ValueError(f"Asset must be a file inside the repository: {value}")
    return resolved


def describe(path):
    data = path.read_bytes()
    return {
        "projectPath": path.relative_to(REPO).as_posix(),
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }


def describe_image(registered, key):
    path = project_path(registered[key])
    result = describe(path)
    for field in ["bytes", "sha256"]:
        if result[field] != registered[field]:
            raise ValueError(f"Registered {field} mismatch: {registered[key]}")
    with Image.open(path) as image:
        image.load()
        if image.size != (registered["width"], registered["height"]):
            raise ValueError(f"Registered dimensions mismatch: {registered[key]}")
        result.update(width=image.width, height=image.height)
    result["src"] = Path(os.path.relpath(path, ROOT)).as_posix()
    return result


def load_concepts(node):
    if not CONCEPTS.is_file():
        raise ValueError("concepts.js is not available yet; create the atlas data before preparing its manifest")
    script = """
import { pathToFileURL } from 'node:url';
const { families, concepts } = await import(pathToFileURL(process.argv[1]).href);
process.stdout.write(JSON.stringify({ families, concepts }));
"""
    process = subprocess.run(
        [node, "--input-type=module", "--eval", script, str(CONCEPTS)],
        check=False, capture_output=True, text=True, encoding="utf-8", cwd=REPO,
    )
    if process.returncode:
        raise ValueError("Could not import concepts.js with Node:\n" + process.stderr.strip())
    try:
        return json.loads(process.stdout)
    except json.JSONDecodeError as error:
        raise ValueError("concepts.js must export JSON-serializable families and concepts without console output") from error


def build_manifest(data):
    families = data.get("families")
    concepts = data.get("concepts")
    if not isinstance(families, list) or len(families) != 6:
        raise ValueError("Expected exactly six families")
    family_ids = [family["id"] for family in families]
    if len(set(family_ids)) != 6 or set(family_ids) != FAMILIES:
        raise ValueError("Family IDs must be fabric/archive/garden/travel/childhood/celebrations")
    if not isinstance(concepts, list) or len(concepts) != 30:
        raise ValueError("Expected exactly 30 concepts")
    ids = [concept["id"] for concept in concepts]
    if any(not isinstance(value, str) or not value.strip() for value in ids) or len(set(ids)) != 30:
        raise ValueError("Concept IDs must be nonempty and unique")
    counts = Counter(concept["family"] for concept in concepts)
    if counts != Counter({family: 5 for family in FAMILIES}):
        raise ValueError("Expected exactly five concepts in each of the six families")

    media = json.loads(MEDIA.read_text(encoding="utf-8"))
    registry = json.loads(SPRITES.read_text(encoding="utf-8"))
    photos = {photo["name"]: photo for photo in media["photos"]}
    sprite_index = {}
    for pack in registry["styles"] + [registry["common"]]:
        for asset in pack["assets"]:
            pair = (pack["id"], asset["id"])
            if pair in sprite_index:
                raise ValueError(f"Duplicate sprite registry entry: {pair}")
            expected = f"assets/album-sprites/png/{pair[0]}/{pair[1]}.png"
            if asset["projectPath"] != expected:
                raise ValueError(f"Unexpected registered sprite path: {asset['projectPath']}")
            sprite_index[pair] = (pack, asset)
    if len(sprite_index) != 159:
        raise ValueError("Expected the existing registry to contain exactly 159 sprites")

    used_photos = set()
    used_sprites = set()
    references = []
    for concept in concepts:
        label = concept["id"]
        if concept["layout"] not in LAYOUTS or concept["material"] not in MATERIALS:
            raise ValueError(f"Unknown layout or material in {label}")
        photo_refs = concept.get("photos")
        decor_refs = concept.get("decor")
        if not isinstance(photo_refs, list) or not 3 <= len(photo_refs) <= 5:
            raise ValueError(f"Expected 3-5 photos in {label}")
        if not isinstance(decor_refs, list) or not 2 <= len(decor_refs) <= 4:
            raise ValueError(f"Expected 2-4 decor objects in {label}")
        for photo in photo_refs:
            if photo["id"] not in photos:
                raise ValueError(f"Unknown photo {photo['id']} in {label}")
            used_photos.add(photo["id"])
        for decor in decor_refs:
            pair = (decor["pack"], decor["id"])
            if pair not in sprite_index:
                raise ValueError(f"Unknown sprite {pair} in {label}")
            used_sprites.add(pair)
        references.append({
            "id": label, "family": concept["family"],
            "layout": concept["layout"], "material": concept["material"],
            "photos": [photo["id"] for photo in photo_refs],
            "decor": [{"pack": decor["pack"], "id": decor["id"]} for decor in decor_refs],
        })

    photo_assets = []
    for photo_id in sorted(used_photos):
        photo = photos[photo_id]
        outputs = {item["file"]: item for item in photo["outputs"]}
        prefix = f"concepts/online-albums/assets/images/{photo_id}"
        full = describe_image(outputs[prefix + ".webp"], "file")
        thumbnail = describe_image(outputs[prefix + "-small.webp"], "file")
        full.update(
            id=photo_id, thumbnail=thumbnail,
            provenance={"source": photo["source"], "description": media["provenance"]},
        )
        if PurePosixPath(photo["source"]).is_absolute() or ":" in photo["source"] or "\\" in photo["source"]:
            raise ValueError(f"Photo provenance must use a relative project path: {photo_id}")
        photo_assets.append(full)

    sprite_assets = []
    for pair in sorted(used_sprites):
        pack, registered = sprite_index[pair]
        asset = describe_image(registered, "projectPath")
        provenance = {"registry": "assets/album-sprites/manifest.json", "generatedDate": registry["generatedDate"]}
        if "sourceConcept" in pack:
            provenance["sourceConcept"] = pack["sourceConcept"]
        asset.update(pack=pair[0], id=pair[1], provenance=provenance)
        sprite_assets.append(asset)

    return {
        "schemaVersion": 1,
        "generator": "concepts/online-albums/styles/prepare_manifest.py",
        "sources": [describe(path) for path in [CONCEPTS, MEDIA, SPRITES]],
        "families": [{"id": family["id"], "title": family["title"], "count": counts[family["id"]]} for family in families],
        "concepts": references,
        "photos": photo_assets,
        "sprites": sprite_assets,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--node", default="node", help="Node executable used to import concepts.js")
    args = parser.parse_args()
    try:
        manifest = build_manifest(load_concepts(args.node))
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f"Cannot prepare atlas assets: {error}\n")
    OUTPUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Prepared 30 concepts, 6 families, {len(manifest['photos'])} photos and {len(manifest['sprites'])} sprites")


if __name__ == "__main__":
    main()
