"""Prepare whole-spread artwork without cropping, repainting or changing originals."""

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
CONCEPTS = ROOT / "concepts.js"
ART = ROOT / "assets/art-20261129"
PROMPTS = ART / "prompts.json"
OUTPUT = ROOT / "assets-manifest.json"
FAMILIES = {"fabric", "archive", "garden", "travel", "childhood", "celebrations"}
SIZES = [("full", (1440, 960), 86), ("small", (600, 400), 80)]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inside_repo(path):
    resolved = path.resolve()
    if not resolved.is_relative_to(REPO):
        raise ValueError("Asset path or symlink escapes the repository")
    return resolved


def project_file(value):
    if not isinstance(value, str) or "\\" in value or ":" in value:
        raise ValueError("References must use relative project paths")
    relative = PurePosixPath(value)
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("Reference escapes the repository")
    path = inside_repo(REPO / relative)
    if not path.is_file():
        raise ValueError(f"Missing reference: {value}")
    return path


def describe(path, data=None, size=None):
    path = inside_repo(path)
    data = path.read_bytes() if data is None else data
    record = {"projectPath": path.relative_to(REPO).as_posix(), "bytes": len(data), "sha256": digest(data)}
    if size is not None:
        record.update(src=path.relative_to(ROOT).as_posix(), width=size[0], height=size[1])
    return record


def write_changed(path, data):
    expected = path.absolute()
    path = inside_repo(path)
    if path != expected:
        raise ValueError("Output symlinks are not supported")
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    if inside_repo(temporary) != temporary:
        raise ValueError("Temporary output symlinks are not supported")
    temporary.write_bytes(data)
    temporary.replace(path)


def load_concepts(node):
    script = """
import { pathToFileURL } from 'node:url';
const { families, concepts } = await import(pathToFileURL(process.argv[1]).href);
process.stdout.write(JSON.stringify({ families, concepts }));
"""
    process = subprocess.run(
        [node, "--input-type=module", "--eval", script, str(inside_repo(CONCEPTS))],
        check=False, capture_output=True, text=True, encoding="utf-8", cwd=REPO,
    )
    if process.returncode:
        raise ValueError("Could not import concepts.js with Node:\n" + process.stderr.strip())
    data = json.loads(process.stdout)
    families, concepts = data["families"], data["concepts"]
    if len(families) != 6 or {item["id"] for item in families} != FAMILIES:
        raise ValueError("Expected the existing six families")
    if len(concepts) != 30 or len({item["id"] for item in concepts}) != 30:
        raise ValueError("Expected exactly 30 unique concept IDs")
    if Counter(item["family"] for item in concepts) != Counter({family: 5 for family in FAMILIES}):
        raise ValueError("Expected five concepts per family")
    if any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", item["id"]) for item in concepts):
        raise ValueError("Concept IDs must be safe filename slugs")
    return families, concepts


def prepare_image(concept, entry):
    source = inside_repo(ART / entry["source"])
    source_bytes = source.read_bytes()
    with Image.open(io.BytesIO(source_bytes)) as image:
        image.load()
        if image.format != "PNG" or image.mode not in {"RGB", "RGBA"}:
            raise ValueError(f"Expected an RGB/RGBA PNG: {concept['id']}")
        if image.width * 2 != image.height * 3:
            raise ValueError(f"Expected an exact whole 3:2 spread: {concept['id']}, got {image.size}")
        source_record = describe(source, source_bytes, image.size)
        outputs = {}
        for folder, size, quality in SIZES:
            encoded = io.BytesIO()
            image.resize(size, Image.Resampling.LANCZOS).save(encoded, "WEBP", quality=quality, method=6)
            data = encoded.getvalue()
            with Image.open(io.BytesIO(data)) as decoded:
                decoded.load()
                if decoded.format != "WEBP" or decoded.size != size:
                    raise ValueError(f"Invalid encoded {folder} image: {concept['id']}")
            path = ART / folder / (concept["id"] + ".webp")
            write_changed(path, data)
            outputs[folder] = describe(path, data, size)
    if digest(source.read_bytes()) != source_record["sha256"]:
        raise ValueError(f"Source changed during preparation: {concept['id']}")
    canonical_entry = json.dumps(entry, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return {
        "id": concept["id"], "title": entry["title"], "family": concept["family"],
        "source": source_record, **outputs,
        "provenance": {
            "tool": entry["tool"], "fictional_people": True, "references": entry["references"],
            "promptRef": {"projectPath": PROMPTS.relative_to(REPO).as_posix(), "entryId": concept["id"], "entrySha256": digest(canonical_entry)},
        },
    }


def prepare(node="node", partial=False):
    sources = [describe(path) for path in [CONCEPTS, PROMPTS]]
    families, concepts = load_concepts(node)
    prompts = json.loads(PROMPTS.read_text(encoding="utf-8"))
    entries = {}
    ids = {concept["id"] for concept in concepts}
    for entry in prompts["entries"]:
        identity = entry["id"]
        if identity not in ids or identity in entries:
            raise ValueError(f"Unknown or duplicate prompt ID: {identity}")
        if entry["source"] != f"originals/{identity}.png":
            raise ValueError(f"Unexpected source path for {identity}")
        if not all(isinstance(entry.get(key), str) and entry[key].strip() for key in ["title", "prompt", "tool"]):
            raise ValueError(f"Missing prompt provenance: {identity}")
        if entry.get("fictional_people") is not True or not isinstance(entry["references"], list):
            raise ValueError(f"Invalid fictional people/reference provenance: {identity}")
        for reference in entry["references"]:
            project_file(reference)
        entries[identity] = entry
    missing = [concept["id"] for concept in concepts if concept["id"] not in entries or not inside_repo(ART / f"originals/{concept['id']}.png").is_file()]
    if missing and not partial:
        raise ValueError(f"Expected all 30 originals with prompt entries; missing {len(missing)}: {', '.join(missing)}. Use --partial only for an explicit preview build.")
    artworks = [prepare_image(concept, entries[concept["id"]]) for concept in concepts if concept["id"] not in missing]
    if len({art["source"]["sha256"] for art in artworks}) != len(artworks):
        raise ValueError("Two concept IDs use identical source PNGs")
    if [describe(path) for path in [CONCEPTS, PROMPTS]] != sources:
        raise ValueError("Concepts or prompts changed during preparation; rerun the build")
    ready = Counter(art["family"] for art in artworks)
    return {
        "schemaVersion": 2, "mode": "partial" if missing else "complete", "complete": not missing,
        "expectedCount": 30, "readyCount": len(artworks), "missing": missing,
        "generator": "concepts/online-albums/styles/prepare_manifest.py", "sources": sources,
        "families": [{"id": family["id"], "title": family["title"], "count": 5, "readyCount": ready[family["id"]]} for family in families],
        "artworks": artworks,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--node", default="node", help="Node executable used to import concept IDs and families")
    parser.add_argument("--partial", action="store_true", help="Prepare only available PNG/prompt pairs and mark the manifest incomplete")
    args = parser.parse_args()
    try:
        manifest = prepare(args.node, args.partial)
        write_changed(OUTPUT, (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f"Cannot prepare artwork: {error}\n")
    print(f"Prepared {manifest['readyCount']}/30 whole artworks; mode={manifest['mode']}; {manifest['readyCount'] * 2} WebP outputs; originals unchanged")


if __name__ == "__main__":
    main()
