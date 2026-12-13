#!/usr/bin/env python3
"""Prepare the medical photography portfolio without changing the originals.

Requires Python 3.10+ and: python -m pip install Pillow fonttools brotli
Run: python scripts/prepare-assets.py
Verify only: python scripts/prepare-assets.py --check
Optionally compare IDs against the planning contact sheet map:
  python scripts/prepare-assets.py --check --reference-map /path/to/portfolio-image-map.json

Desktop/mobile AVIF files are byte-for-byte copies of the prepared archives.
The homepage cover is encoded directly from the reviewed full-resolution source.
Thumbnails are encoded from the original JPGs, not from compressed AVIFs.
All newly encoded AVIFs use quality 75, 4:4:4, encoder speed 6 and retain ICC.
The 252-image source sequence remains stable; images 20 and 207 are excluded.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import shutil
from urllib.request import Request, urlopen

from fontTools.ttLib import TTFont
from PIL import Image, ImageOps


PROJECT_SLUGS = {
    "Dental Smile": "dental-smile",
    "Satori Dent": "satori-dent",
    "Simpla Dental": "simpla-dental",
    "Weeksmile": "weeksmile",
    "Зубфея": "zubfeya",
    "Павел, врач-анестезиолог": "pavel-anesteziolog",
    "Стомалина": "stomalina",
}

FONT_PACKAGES = {"golos-text": "5.3.0", "unbounded": "5.3.0", "manrope": "5.3.0"}
ENCODING = {"quality": 75, "subsampling": "4:4:4", "speed": 6, "max_threads": 2}
WEBSITE_EXCLUDED_IDS = frozenset({20, 207})


def file_hash(path: Path) -> str:
    with path.open("rb") as handle:
        return sha256(handle.read()).hexdigest()


def snapshot(paths: list[Path]) -> dict[str, tuple[int, int, str]]:
    return {str(p): (p.stat().st_size, p.stat().st_mtime_ns, file_hash(p)) for p in paths}


def copy_unchanged(source: Path, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists() and file_hash(source) == file_hash(destination):
        return
    temporary = destination.with_name(destination.name + ".tmp")
    shutil.copy2(source, temporary)
    temporary.replace(destination)


def save_avif(image: Image.Image, destination: Path, profile: bytes) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(destination.name + ".tmp")
    image.save(temporary, format="AVIF", icc_profile=profile, exif=b"", xmp=b"", **ENCODING)
    temporary.replace(destination)


def scaled_size(size: tuple[int, int], short_edge: int) -> tuple[int, int]:
    factor = min(1, short_edge / min(size))
    return tuple(round(axis * factor) for axis in size)


def source_records(root: Path) -> list[dict]:
    # Stable IDs come from the reviewed registry, never from alphabetical filenames.
    registry = root / "src" / "data" / "photo-assets.json"
    if registry.exists():
        entries = json.loads(registry.read_text(encoding="utf-8"))
        if [entry["id"] for entry in entries] != list(range(1, 253)):
            raise ValueError("The source registry must retain all 252 stable IDs")
        if {entry["id"] for entry in entries if entry["excluded"]} != WEBSITE_EXCLUDED_IDS:
            raise ValueError("The reviewed exclusions must remain IDs 20 and 207")
        if len({entry["alt"] for entry in entries}) != len(entries):
            raise ValueError("Each reviewed image needs an individual description")
        manifest = json.loads((root / "src/data/photos.json").read_text(encoding="utf-8"))
        versions = {entry["id"]: entry.get("version") for entry in manifest}
        records = []
        for entry in entries:
            relative = Path(entry["archiveRelative"])
            original = root / "Оригинальные фото" / entry["originalRelative"] if entry["originalRelative"] else None
            record = {**entry, "relative": relative, "desktop": root / "Avif" / relative,
                      "mobile": root / "Avif-mobile" / relative, "original": original,
                      "version": versions.get(entry["id"])}
            for key in ("desktop", "mobile", "original"):
                if record[key] is not None and not record[key].is_file():
                    raise FileNotFoundError(record[key])
            if original is None and entry["id"] != 20:
                raise ValueError(f"Unexpected missing original: {entry['id']}")
            records.append(record)
        actual_originals = {p.resolve() for p in (root / "Оригинальные фото").rglob("*")
                            if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".tif", ".tiff"}}
        if actual_originals != {record["original"].resolve() for record in records if record["original"]}:
            raise ValueError("The reviewed registry does not match the full-resolution original collection")
        for directory, key in (("Avif", "desktop"), ("Avif-mobile", "mobile")):
            if {p.resolve() for p in (root / directory).rglob("*.avif")} != {record[key].resolve() for record in records}:
                raise ValueError(f"Unexpected archive membership: {directory}")
        return records
    raise FileNotFoundError("Missing reviewed source registry: src/data/photo-assets.json")


def prepare_photo(record: dict, root: Path, write: bool) -> dict:
    relative = record["relative"]
    media = root / "public" / "media"
    desktop_target = media / "desktop" / relative
    mobile_target = media / "mobile" / relative
    thumb_target = media / "thumbs" / relative
    if write:
        copy_unchanged(record["desktop"], desktop_target)
        copy_unchanged(record["mobile"], mobile_target)
        with Image.open(record["original"]) as opened:
            profile = opened.info.get("icc_profile", b"")
            original = ImageOps.exif_transpose(opened).convert("RGB")
            thumb = original.resize(scaled_size(original.size, 480), Image.Resampling.LANCZOS)
            save_avif(thumb, thumb_target, profile)
    with Image.open(record["original"]) as original:
        profile = original.info.get("icc_profile", b"")
        original_size = ImageOps.exif_transpose(original).size
        expected_thumb = scaled_size(original_size, 480)
    if file_hash(record["desktop"]) != file_hash(desktop_target):
        raise ValueError(f"Desktop copy differs: {relative}")
    if file_hash(record["mobile"]) != file_hash(mobile_target):
        raise ValueError(f"Mobile copy differs: {relative}")
    dimensions = []
    for target in (desktop_target, mobile_target, thumb_target):
        with Image.open(target) as image:
            image.load()
            if image.info.get("icc_profile", b"") != profile:
                raise ValueError(f"ICC profile differs: {target}")
            if image.info.get("exif") or image.info.get("xmp"):
                raise ValueError(f"Unexpected EXIF/XMP: {target}")
            dimensions.append(image.size)
    if dimensions != [scaled_size(original_size, edge) for edge in (2100, 1080, 480)]:
        raise ValueError(f"Unexpected dimensions: {relative}: {dimensions}")
    parts = relative.parts
    result = {
        "id": record["id"],
        "projectSlug": PROJECT_SLUGS[parts[0]],
        "group": "/".join(parts[1:-1]) or "Общая",
        "originalRelative": record["original"].relative_to(root / "Оригинальные фото").as_posix(),
        "src": "/media/desktop/" + relative.as_posix(),
        "mobileSrc": "/media/mobile/" + relative.as_posix(),
        "thumbSrc": "/media/thumbs/" + relative.as_posix(),
        "width": dimensions[0][0], "height": dimensions[0][1],
        "mobileWidth": dimensions[1][0], "mobileHeight": dimensions[1][1],
        "thumbWidth": dimensions[2][0], "thumbHeight": dimensions[2][1],
        "alt": record["alt"],
    }
    if record.get("version"):
        if file_hash(record["original"])[:12] != record["version"]:
            raise ValueError(f"Original changed; refresh this project before preparing assets: {relative}")
        result["version"] = record["version"]
    return result


def prepare_cover(root: Path, write: bool) -> None:
    config_path = root / "src/data/cover.json"
    if config_path.exists():
        config = json.loads(config_path.read_text(encoding="utf-8"))
        record = next(item for item in source_records(root) if item["id"] == config["sourceId"])
        source = record["original"]
        targets = {key: root / "public" / config[key].lstrip("/")
                   for key in ("src", "mobileSrc", "mobilePortraitSrc", "ogSrc")}
        archive = root / config["archiveRelative"]
        with Image.open(source) as opened:
            profile = opened.info.get("icc_profile", b"")
            image = ImageOps.exif_transpose(opened).convert("RGB")
            expected = {"src": scaled_size(image.size, 2100), "mobileSrc": (1080, round(image.height * 1080 / image.width)),
                        "mobilePortraitSrc": (1080, 1350), "ogSrc": (1200, 630)}
            if write:
                save_avif(image.resize(expected["src"], Image.Resampling.LANCZOS), targets["src"], profile)
                save_avif(image.resize(expected["mobileSrc"], Image.Resampling.LANCZOS), targets["mobileSrc"], profile)
                # Preserve the previous portrait crop as a named derivative; the page uses the full scene.
                crop_width = round(image.height * 4 / 5)
                crop_left = min(round(image.width * 72 / 3433), image.width - crop_width)
                crop = image.crop((crop_left, 0, crop_left + crop_width, image.height))
                save_avif(crop.resize(expected["mobilePortraitSrc"], Image.Resampling.LANCZOS), targets["mobilePortraitSrc"], profile)
                og = ImageOps.fit(image, expected["ogSrc"], Image.Resampling.LANCZOS, centering=(0.35, 0.2))
                targets["ogSrc"].parent.mkdir(parents=True, exist_ok=True)
                og.save(targets["ogSrc"], quality=90, subsampling=0, optimize=True, icc_profile=profile, exif=b"")
                copy_unchanged(targets["src"], archive)
        for key, target in targets.items():
            with Image.open(target) as image:
                image.load()
                if image.size != expected[key] or image.info.get("icc_profile", b"") != profile:
                    raise ValueError(f"Invalid cover dimensions or color profile: {target}")
                if image.info.get("exif") or image.info.get("xmp"):
                    raise ValueError(f"Unexpected cover metadata: {target}")
        if file_hash(archive) != file_hash(targets["src"]):
            raise ValueError("Prepared cover and public cover differ")
        updated = {**config, "version": file_hash(source)[:12], "alt": record["alt"],
                   "width": expected["src"][0], "height": expected["src"][1],
                   "mobileWidth": expected["mobileSrc"][0], "mobileHeight": expected["mobileSrc"][1]}
        if write:
            config_path.write_text(json.dumps(updated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        elif config != updated:
            raise ValueError("Cover configuration differs from its original")
        return
    raise FileNotFoundError("Missing cover configuration: src/data/cover.json")


def enforce_website_exclusions(root: Path, records: list[dict], write: bool) -> None:
    """Remove only named generated copies, never the original source collections."""
    media_root = (root / "public" / "media").resolve()
    for record in records:
        if record["id"] not in WEBSITE_EXCLUDED_IDS:
            continue
        for variant in ("desktop", "mobile", "thumbs"):
            target = (media_root / variant / record["relative"]).resolve()
            if not target.is_relative_to(media_root) or target == media_root:
                raise ValueError(f"Excluded image resolves outside generated media: {target}")
            if target.exists():
                if not write:
                    raise ValueError(f"Excluded image remains publicly exported: {target}")
                target.unlink()


def download(url: str) -> bytes:
    request = Request(url, headers={"User-Agent": "MedicalPortfolioAssetPipeline/1.0"})
    with urlopen(request, timeout=40) as response:
        return response.read()


def prepare_fonts(root: Path, write: bool) -> None:
    directory = root / "public" / "fonts"
    if write:
        directory.mkdir(parents=True, exist_ok=True)
    for family, version in FONT_PACKAGES.items():
        base = f"https://cdn.jsdelivr.net/npm/@fontsource-variable/{family}@{version}"
        for subset in ("latin", "cyrillic"):
            filename = f"{family}-{subset}-wght-normal.woff2"
            target = directory / filename
            if write and not target.exists():
                data = download(base + "/files/" + filename)
                if data[:4] != b"wOF2":
                    raise ValueError(f"Not a WOFF2 font: {filename}")
                target.write_bytes(data)
            with TTFont(target) as font:
                axes = {axis.axisTag: (axis.minValue, axis.maxValue) for axis in font["fvar"].axes}
                if "wght" not in axes or axes["wght"][0] == axes["wght"][1]:
                    raise ValueError(f"Font is not variable: {filename}")
                codepoint = ord("А" if subset == "cyrillic" else "A")
                if codepoint not in font.getBestCmap():
                    raise ValueError(f"Missing {subset} character coverage: {filename}")
        license_file = directory / f"{family}-OFL.txt"
        if write and not license_file.exists():
            license_file.write_bytes(download(base + "/LICENSE"))
        if "SIL OPEN FONT LICENSE" not in license_file.read_text(encoding="utf-8"):
            raise ValueError(f"Missing OFL license: {family}")
    if write:
        provenance = {
            "source": "Google Fonts, distributed as unmodified variable WOFF2 subsets by Fontsource",
            "license": "SIL Open Font License 1.1",
            "packages": {family: {"version": version, "url": f"https://cdn.jsdelivr.net/npm/@fontsource-variable/{family}@{version}/", "googleFonts": f"https://fonts.google.com/specimen/{ {'golos-text': 'Golos+Text', 'unbounded': 'Unbounded', 'manrope': 'Manrope'}[family]}"} for family, version in FONT_PACKAGES.items()},
        }
        (directory / "sources.json").write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--check", action="store_true", help="Validate existing outputs without writing")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--reference-map", type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    records = source_records(root)
    if args.reference_map:
        reference = json.loads(args.reference_map.read_text(encoding="utf-8"))
        expected = [(entry["number"], entry["relative_path"].replace("\\", "/")) for entry in reference]
        actual = [(entry["id"], entry["relative"].as_posix()) for entry in records]
        if actual != expected:
            raise ValueError("Photo IDs do not match the contact sheet map")
    input_files = [entry[key] for entry in records for key in ("original", "desktop", "mobile") if entry[key] is not None]
    before = snapshot(input_files)
    website_records = [record for record in records if record["id"] not in WEBSITE_EXCLUDED_IDS]
    if len(website_records) != 250:
        raise ValueError(f"Expected 250 website photos, got {len(website_records)}")
    enforce_website_exclusions(root, records, not args.check)
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as executor:
        photos = list(executor.map(lambda entry: prepare_photo(entry, root, not args.check), website_records))
    manifest = root / "src" / "data" / "photos.json"
    if args.check:
        if json.loads(manifest.read_text(encoding="utf-8")) != photos:
            raise ValueError("Manifest differs from the verified source assets")
    else:
        manifest.parent.mkdir(parents=True, exist_ok=True)
        manifest.write_text(json.dumps(photos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    prepare_cover(root, not args.check)
    prepare_fonts(root, not args.check)
    if snapshot(input_files) != before:
        raise ValueError("A source file changed while preparing the assets")
    total = lambda name: sum((root / "public" / "media" / name / entry["relative"]).stat().st_size for entry in website_records)
    print(json.dumps({"photos": len(photos), "originalPhotos": sum(entry["original"] is not None for entry in records), "excludedIds": sorted(WEBSITE_EXCLUDED_IDS), "projects": len(PROJECT_SLUGS), "desktopBytes": total("desktop"), "mobileBytes": total("mobile"), "thumbnailBytes": total("thumbs"), "originalsAndAvifSourcesUnchanged": True, "allColorProfilesPreserved": True, "allImagesDecoded": True, "contactSheetIdsVerified": bool(args.reference_map), "mode": "check" if args.check else "prepare"}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
