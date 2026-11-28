import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageOps, __version__ as pillow_version


ROOT = Path(__file__).resolve().parents[2]
DESTINATION = Path(__file__).resolve().parent

PHOTOS = {
    "first-steps": "assets/collections/photo-concepts-20/originals/pc010.png",
    "family-album": "research/letopis-visuals-2026-11-28/generated/letopis-23-mother-daughter-album.png",
    "generations": "research/letopis-visuals-2026-11-28/generated/letopis-28-four-generations-doorway.png",
    "summer-table": "research/letopis-visuals-2026-11-28/generated/letopis-32-summer-dacha-table.png",
    "train": "research/letopis-visuals-2026-11-28/generated/letopis-33-train-window-journey.png",
    "seaside": "research/letopis-visuals-2026-11-28/generated/letopis-34-seaside-couple-snapshot.png",
    "courtyard": "research/letopis-visuals-2026-11-28/generated/letopis-40-childhood-courtyard.png",
    "wedding": "research/letopis-visuals-2026-11-28/generated/letopis-43-parents-wedding-memory.png",
    "grandfather": "research/letopis-life-details-2026-11-28/generated/letopis-113-grandfather-storytime.png",
    "recipe-cooking": "assets/stories/mothers-recipe/01-cooking.png",
    "recipe-grandmother": "assets/stories/mothers-recipe/02-grandmother.png",
    "recipe-hands": "assets/stories/mothers-recipe/03-hands-and-recipe.png",
    "recipe-tea": "assets/stories/mothers-recipe/04-tea-and-album.png",
}

SPRITES = {
    "tape": "assets/collections/family-archive/png/18-torn-masking-tape-strip.png",
    "ticket": "assets/collections/travel/png/06-blank-railway-ticket.png",
    "apple-blossom": "assets/collections/plants/png/03-apple-blossom-twig.png",
    "lily": "assets/collections/plants/png/07-lily-of-the-valley-stem.png",
    "letters": "assets/collections/family-archive/png/03-tied-letters.png",
    "letters-wide": "assets/collections/family-archive/png/03-tied-letters.png",
    "envelope": "assets/collections/family-archive/png/02-open-envelope.png",
    "postcard": "assets/collections/family-archive/png/06-blank-postcard.png",
    "tape-ui": "assets/collections/family-archive/png/18-torn-masking-tape-strip.png",
    "ticket-ui": "assets/collections/travel/png/06-blank-railway-ticket.png",
    "apple-blossom-ui": "assets/collections/plants/png/03-apple-blossom-twig.png",
    "lily-ui": "assets/collections/plants/png/07-lily-of-the-valley-stem.png",
    "letters-ui": "assets/collections/family-archive/png/03-tied-letters.png",
    "envelope-ui": "assets/collections/family-archive/png/02-open-envelope.png",
}

SPRITE_MAX_SIDE = {
    "letters-wide": 1000,
    "tape-ui": 160,
    "ticket-ui": 256,
    "apple-blossom-ui": 256,
    "lily-ui": 256,
    "letters-ui": 192,
    "envelope-ui": 440,
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_webp(image, path, quality):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=quality, method=6)
    with Image.open(path) as decoded:
        decoded.load()
        if decoded.size != image.size or decoded.format != "WEBP":
            raise RuntimeError(f"Invalid output: {path.relative_to(ROOT)}")
        alpha_extrema = decoded.convert("RGBA").getchannel("A").getextrema()
        if image.mode == "RGBA" and alpha_extrema != (0, 255):
            raise RuntimeError(f"Transparency lost: {path.relative_to(ROOT)}")
        return {
            "file": path.relative_to(ROOT).as_posix(),
            "format": "WEBP",
            "width": decoded.width,
            "height": decoded.height,
            "bytes": path.stat().st_size,
            "sha256": digest(path),
            "quality": quality,
            "alpha": alpha_extrema[0] < 255,
            "alpha_extrema": list(alpha_extrema),
        }


def photo_variant(image, width):
    target_width = min(width, image.width)
    target_height = round(image.height * target_width / image.width)
    return image.resize((target_width, target_height), Image.Resampling.LANCZOS)


def main():
    sources = list(dict.fromkeys([*PHOTOS.values(), *SPRITES.values()]))
    hashes_before = {source: digest(ROOT / source) for source in sources}
    manifest = {
        "version": 1,
        "generator": "concepts/online-albums/prepare_media.py",
        "pillow_version": pillow_version,
        "provenance": "Existing project AI illustrations; people and archive scenes are fictional demonstrations.",
        "photos": [],
        "sprites": [],
    }

    for name, source in PHOTOS.items():
        with Image.open(ROOT / source) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
        outputs = []
        for suffix, width, quality in [("", 1000, 84), ("-small", 420, 80)]:
            path = DESTINATION / "assets/images" / f"{name}{suffix}.webp"
            outputs.append(write_webp(photo_variant(image, width), path, quality))
        manifest["photos"].append({
            "name": name,
            "source": source,
            "source_width": image.width,
            "source_height": image.height,
            "outputs": outputs,
        })

    for name, source in SPRITES.items():
        with Image.open(ROOT / source) as original:
            image = original.convert("RGBA")
        alpha = image.getchannel("A")
        # Generated originals contain invisible alpha 1-4 specks outside the object.
        bbox = alpha.point(lambda value: 255 if value > 4 else 0).getbbox()
        if not bbox or alpha.getextrema() != (0, 255):
            raise RuntimeError(f"Expected transparent source: {source}")
        crop = image.crop(bbox)
        margin_x = math.ceil(crop.width * 0.03)
        margin_y = math.ceil(crop.height * 0.03)
        padded = Image.new("RGBA", (crop.width + margin_x * 2, crop.height + margin_y * 2))
        padded.paste(crop, (margin_x, margin_y))
        max_side = SPRITE_MAX_SIDE.get(name, 640)
        padded.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        path = DESTINATION / "assets/sprites" / f"{name}.webp"
        manifest["sprites"].append({
            "name": name,
            "source": source,
            "source_width": image.width,
            "source_height": image.height,
            "source_alpha_bbox": list(alpha.getbbox()),
            "source_crop_bbox": list(bbox),
            "crop_alpha_threshold": 4,
            "padding_fraction": 0.03,
            "padding_source_pixels": [margin_x, margin_y],
            "output": write_webp(padded, path, 88),
        })

    hashes_after = {source: digest(ROOT / source) for source in sources}
    if hashes_before != hashes_after:
        raise RuntimeError("An original changed during media preparation")
    manifest["source_checks"] = [
        {
            "file": source,
            "sha256_before": hashes_before[source],
            "sha256_after": hashes_after[source],
            "unchanged": True,
        }
        for source in sources
    ]
    outputs = [output for photo in manifest["photos"] for output in photo["outputs"]]
    outputs.extend(sprite["output"] for sprite in manifest["sprites"])
    manifest["totals"] = {"files": len(outputs), "bytes": sum(output["bytes"] for output in outputs)}
    manifest_path = DESTINATION / "media-manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(manifest["totals"]))
    print(f"Original hashes unchanged: {len(sources)}/{len(sources)}")
    print(manifest_path.relative_to(ROOT).as_posix())


if __name__ == "__main__":
    main()
