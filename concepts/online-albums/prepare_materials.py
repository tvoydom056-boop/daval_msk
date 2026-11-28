"""Encode the existing linen PNG for the UI without changing its dimensions."""

import hashlib
import io
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "assets/materials/linen-source.png"
OUTPUT = ROOT / "assets/materials/linen.webp"
MANIFEST = ROOT / "materials-manifest.json"


def describe(path, data, size):
    return {
        "path": path.relative_to(ROOT).as_posix(),
        "sha256": hashlib.sha256(data).hexdigest(),
        "bytes": len(data),
        "width": size[0],
        "height": size[1],
    }


def main():
    source_bytes = SOURCE.read_bytes()
    with Image.open(io.BytesIO(source_bytes)) as image:
        if image.format != "PNG":
            raise ValueError("Expected assets/materials/linen-source.png to be a PNG")
        image.load()
        size = image.size
        encoded = io.BytesIO()
        image.save(encoded, format="WEBP", quality=82, method=6)

    webp_bytes = encoded.getvalue()
    with Image.open(io.BytesIO(webp_bytes)) as decoded:
        decoded.load()
        if decoded.format != "WEBP" or decoded.size != size:
            raise ValueError("Encoded WebP format or dimensions do not match")

    OUTPUT.write_bytes(webp_bytes)
    manifest = {
        "schemaVersion": 1,
        "provenance": "OpenAI built-in imagegen",
        "source": describe(SOURCE, source_bytes, size),
        "output": describe(OUTPUT, webp_bytes, size),
    }
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Prepared {OUTPUT.relative_to(ROOT).as_posix()}: {size[0]}x{size[1]}, {len(webp_bytes)} bytes")


if __name__ == "__main__":
    main()
