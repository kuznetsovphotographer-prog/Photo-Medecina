#!/usr/bin/env python3
"""Apply the reviewed photo names without changing original bytes or gallery IDs.

The immutable pre-migration inventory and three visual reviews live in
output/seo-images. Run without --apply to validate and write the rename plan.
The operation can resume after an interrupted conversion: existing renamed
originals are checked against their recorded SHA256 before any work proceeds.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import csv
from datetime import datetime, timezone
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import re
import shutil
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/seo-images"
spec = spec_from_file_location("asset_helpers", ROOT / "scripts/prepare-assets.py")
helpers = module_from_spec(spec)
spec.loader.exec_module(helpers)


def read(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def safe(base: Path, relative: str) -> Path:
    target = (base / relative).resolve()
    if not target.is_relative_to(base.resolve()) or target == base.resolve():
        raise ValueError(f"Path outside intended folder: {relative}")
    return target


def gallery_members(entries):
    result = {}
    for slug in dict.fromkeys(e["projectSlug"] for e in entries):
        project = [e for e in entries if e["projectSlug"] == slug]
        groups = dict.fromkeys(e["group"] for e in project)
        result[slug] = [e["id"] for group in groups for e in
                        [x for x in project if x["group"] == group][:len([x for x in project if x["group"] == group]) // 2 * 2]]
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    inventory = read(OUT / "source-inventory-before.json")
    before = read(OUT / "manifest-before.json")
    by_id = {e["id"]: e for e in before}
    reviews = [entry for letter in "abc" for entry in read(OUT / f"review-{letter}.json")]
    if len(reviews) != 250 or {e["id"] for e in reviews} != set(by_id):
        raise ValueError("Visual reviews do not cover the exact 250 current photo IDs")
    if len({e["id"] for e in reviews}) != 250 or len({e["alt"] for e in reviews}) != 250:
        raise ValueError("Duplicate photo IDs or alternative descriptions")
    reviewed = {e["id"]: e for e in reviews}
    reviewed[20] = {"stem": "panoramic-dental-xray-room", "alt": "Панорамный рентгеновский аппарат Dental Smile у стены со схемой зубов", "reviewed": True}
    reviewed[207] = {"stem": "aquarium-in-clinic-waiting-area", "alt": "Аквариум и два серых кресла в светлой зоне ожидания Стомалины", "reviewed": True}
    plan = []
    for entry in inventory:
        review = reviewed[entry["id"]]
        if review.get("reviewed") is not True or not re.fullmatch(r"[a-z]+(?:-[a-z]+){2,7}", review["stem"]):
            raise ValueError(f"Invalid reviewed name: {entry['id']}")
        if not 45 <= len(review["alt"]) <= 180:
            raise ValueError(f"Invalid alternative description: {entry['id']}")
        folder = Path(entry["archiveRelative"]).parts[0]
        slug = helpers.PROJECT_SLUGS[folder]
        stem = f"{slug}-{review['stem']}-{entry['id']:03d}"
        archive = Path(entry["archiveRelative"]).with_name(stem + ".avif").as_posix()
        original = (Path(entry["originalRelative"]).with_name(stem + Path(entry["originalRelative"]).suffix.lower()).as_posix()
                    if entry["originalRelative"] else None)
        plan.append({**entry, "projectSlug": slug, "group": "/".join(Path(archive).parts[1:-1]) or "Общая",
                     "newOriginalRelative": original, "newArchiveRelative": archive, "alt": review["alt"]})
    if len({e["newArchiveRelative"].casefold() for e in plan}) != 252:
        raise ValueError("Filename collision")
    # Resolve and check every source/destination before the first move.
    for entry in plan:
        for directory, old, new in (("Оригинальные фото", entry["originalRelative"], entry["newOriginalRelative"]),
                                    ("Avif", entry["archiveRelative"], entry["newArchiveRelative"]),
                                    ("Avif-mobile", entry["archiveRelative"], entry["newArchiveRelative"])):
            if old is None:
                continue
            source, target = safe(ROOT / directory, old), safe(ROOT / directory, new)
            if source.exists() and target.exists() and source != target:
                raise FileExistsError(f"Refusing to overwrite during rename: {target}")
            if not source.is_file() and not target.is_file():
                raise FileNotFoundError(source)
            if directory == "Оригинальные фото":
                actual = source if source.exists() else target
                if helpers.file_hash(actual) != entry["originalSha256"] or actual.stat().st_mtime_ns != entry["originalMtimeNs"]:
                    raise ValueError(f"Original changed since visual inventory: {entry['id']}")
    write(OUT / "rename-plan.json", plan)
    with (OUT / "photo-name-map.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        fields = ["id", "projectSlug", "excluded", "originalRelative", "newOriginalRelative", "archiveRelative", "newArchiveRelative", "alt", "originalSha256"]
        csv_writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        csv_writer.writeheader()
        csv_writer.writerows(plan)
    print(f"Validated: 251 original renames, 252 archive pairs, 250 reviewed website photos; apply={args.apply}", flush=True)
    if not args.apply:
        return

    for entry in plan:
        for directory, old, new in (("Оригинальные фото", entry["originalRelative"], entry["newOriginalRelative"]),
                                    ("Avif", entry["archiveRelative"], entry["newArchiveRelative"]),
                                    ("Avif-mobile", entry["archiveRelative"], entry["newArchiveRelative"])):
            if old is None:
                continue
            source, target = safe(ROOT / directory, old), safe(ROOT / directory, new)
            if source.exists() and source != target:
                source.rename(target)
    registry = [{"id": e["id"], "projectSlug": e["projectSlug"], "group": e["group"],
                 "originalRelative": e["newOriginalRelative"], "archiveRelative": e["newArchiveRelative"],
                 "alt": e["alt"], "excluded": e["excluded"]} for e in plan]
    write(ROOT / "src/data/photo-assets.json", registry)
    print("Originals and prepared archives renamed. Starting conversion from full-resolution originals.", flush=True)

    def convert(entry):
        source = safe(ROOT / "Оригинальные фото", entry["newOriginalRelative"])
        relative = entry["newArchiveRelative"]
        desktop, mobile = safe(ROOT / "Avif", relative), safe(ROOT / "Avif-mobile", relative)
        thumb = safe(ROOT / "public/media/thumbs", relative)
        with Image.open(source) as opened:
            profile = opened.info.get("icc_profile", b"")
            original = ImageOps.exif_transpose(opened).convert("RGB")
            targets = [(desktop, 2100), (mobile, 1080)] + ([] if entry["excluded"] else [(thumb, 480)])
            dimensions = []
            for target, edge in targets:
                size = helpers.scaled_size(original.size, edge)
                resized = original.resize(size, Image.Resampling.LANCZOS) if size != original.size else original.copy()
                helpers.save_avif(resized, target, profile)
                with Image.open(target) as verified:
                    verified.load()
                    if verified.size != size or verified.info.get("icc_profile", b"") != profile or verified.info.get("exif") or verified.info.get("xmp"):
                        raise ValueError(f"Invalid AVIF: {target}")
                dimensions.append(size)
        if entry["excluded"]:
            return None
        helpers.copy_unchanged(desktop, safe(ROOT / "public/media/desktop", relative))
        helpers.copy_unchanged(mobile, safe(ROOT / "public/media/mobile", relative))
        result = {**by_id[entry["id"]], "originalRelative": entry["newOriginalRelative"],
                  "src": "/media/desktop/" + relative, "mobileSrc": "/media/mobile/" + relative,
                  "thumbSrc": "/media/thumbs/" + relative, "alt": entry["alt"], "version": entry["originalSha256"][:12],
                  "width": dimensions[0][0], "height": dimensions[0][1],
                  "mobileWidth": dimensions[1][0], "mobileHeight": dimensions[1][1],
                  "thumbWidth": dimensions[2][0], "thumbHeight": dimensions[2][1]}
        return result

    converted = {}
    sources = [e for e in plan if e["newOriginalRelative"]]
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as executor:
        pending = {executor.submit(convert, e): e["id"] for e in sources}
        for count, future in enumerate(as_completed(pending), 1):
            value = future.result()
            if value:
                converted[value["id"]] = value
            if count % 10 == 0 or count == len(sources):
                print(f"Converted {count}/{len(sources)} originals", flush=True)
    manifest = [converted[e["id"]] for e in before]
    if gallery_members(manifest) != gallery_members(before) or [e["id"] for e in manifest] != [e["id"] for e in before]:
        raise ValueError("Gallery membership or order changed")
    write(ROOT / "src/data/photos.json", manifest)
    cover_entry = next(e for e in plan if e["id"] == 89)
    cover_stem = Path(cover_entry["newArchiveRelative"]).stem
    cover = {"sourceId": 89, "src": f"/media/cover/{cover_stem}-desktop.avif",
             "mobileSrc": f"/media/cover/{cover_stem}-mobile.avif",
             "mobilePortraitSrc": f"/media/cover/{cover_stem}-mobile-portrait.avif",
             "ogSrc": f"/media/cover/{cover_stem}-social.jpg", "archiveRelative": f"{cover_stem}-homepage.avif",
             "alt": cover_entry["alt"], "width": 3433, "height": 2100, "mobileWidth": 1080, "mobileHeight": 661,
             "version": cover_entry["originalSha256"][:12]}
    write(ROOT / "src/data/cover.json", cover)
    legacy_cover = ROOT / "Обложка.avif"
    if legacy_cover.exists():
        shutil.copy2(legacy_cover, OUT / "previous-cover.avif")
    helpers.prepare_cover(ROOT, True)
    # Verify unchanged source bytes, timestamps, dimensions at their NEW names.
    for entry in sources:
        path = safe(ROOT / "Оригинальные фото", entry["newOriginalRelative"])
        if helpers.file_hash(path) != entry["originalSha256"] or path.stat().st_mtime_ns != entry["originalMtimeNs"]:
            raise ValueError(f"Original was modified: {entry['id']}")
        with Image.open(path) as original:
            if list(ImageOps.exif_transpose(original).size) != entry["originalSize"]:
                raise ValueError(f"Original dimensions changed: {entry['id']}")
    # Only remove superseded generated copies after conversion and manifest verification.
    for entry in plan:
        for variant in ("desktop", "mobile", "thumbs"):
            old = safe(ROOT / "public/media" / variant, entry["archiveRelative"])
            if old.is_file():
                old.unlink()
    for name in ("cover.avif", "cover-mobile-wide.avif", "cover-mobile.avif", "og-preview.jpg"):
        old = safe(ROOT / "public/media", name)
        if old.is_file():
            old.unlink()
    if legacy_cover.exists():
        legacy_cover.unlink()
    report = {"completedAtUtc": datetime.now(timezone.utc).isoformat(), "originalsRenamed": len(sources),
              "websitePhotos": len(manifest), "publicPhotoVariants": len(manifest) * 3,
              "projectGalleryPreviews": sum(map(len, gallery_members(manifest).values())),
              "excludedIds": [20, 207], "sameGalleryIdsAndOrder": True,
              "originalHashesTimestampsAndDimensionsUnchanged": True,
              "originalBytes": sum(e["originalBytes"] for e in sources),
              "allAvifDecodedAndProfilesPreserved": True, "encoding": helpers.ENCODING,
              "coverSourceId": 89, "coverSourceSha256": cover_entry["originalSha256"],
              "galleryMembers": gallery_members(manifest), "reviewFiles": [f"review-{x}.json" for x in "abc"]}
    write(OUT / "migration-report.json", report)
    print(json.dumps({k: v for k, v in report.items() if k != "galleryMembers"}, ensure_ascii=True, indent=2), flush=True)


if __name__ == "__main__":
    main()
