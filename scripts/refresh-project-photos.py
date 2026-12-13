#!/usr/bin/env python3
"""Refresh one existing project's AVIF derivatives from its current originals.

Preserves IDs, paths, captions and all other projects. Missing originals are
reported and their existing derivatives are retained; no deletion is inferred.
Uses the same AVIF settings as prepare-assets.py, without enlarging small files.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
import json
from pathlib import Path

from PIL import Image, ImageCms, ImageOps


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--project", default="dental-smile")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    root = args.root.resolve()
    spec = spec_from_file_location("prepare_assets", root / "scripts" / "prepare-assets.py")
    assert spec and spec.loader
    helpers = module_from_spec(spec)
    spec.loader.exec_module(helpers)
    manifest_path = root / "src" / "data" / "photos.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    project_entries = [entry for entry in manifest if entry["projectSlug"] == args.project]
    if not project_entries:
        raise ValueError(f"Unknown project: {args.project}")
    original_root = root / "Оригинальные фото"
    present = [entry for entry in project_entries if (original_root / entry["originalRelative"]).is_file()]
    missing = [entry for entry in project_entries if entry not in present]
    folder = Path(project_entries[0]["originalRelative"]).parts[0]
    source_files = sorted(path for path in (original_root / folder).rglob("*")
                          if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".tif", ".tiff"})
    registry_path = root / "src/data/photo-assets.json"
    excluded_sources = {original_root / entry["originalRelative"] for entry in json.loads(registry_path.read_text(encoding="utf-8"))
                        if entry["excluded"] and entry["originalRelative"]} if registry_path.exists() else set()
    if set(source_files) - excluded_sources != {original_root / entry["originalRelative"] for entry in present}:
        raise ValueError("Current originals do not match existing manifest entries; add new photos explicitly first")
    source_before = helpers.snapshot(source_files)

    def target_paths(entry: dict) -> dict[str, Path]:
        relative = Path(entry["originalRelative"]).with_suffix(".avif")
        return {
            "preparedDesktop": root / "Avif" / relative,
            "preparedMobile": root / "Avif-mobile" / relative,
            "publicDesktop": root / "public" / entry["src"].lstrip("/"),
            "publicMobile": root / "public" / entry["mobileSrc"].lstrip("/"),
            "publicThumbnail": root / "public" / entry["thumbSrc"].lstrip("/"),
        }

    def stats(entries: list[dict]) -> dict:
        totals: dict[str, dict] = {}
        for entry in entries:
            for kind, target in target_paths(entry).items():
                value = totals.setdefault(kind, {"count": 0, "bytes": 0})
                if target.exists():
                    value["count"] += 1
                    value["bytes"] += target.stat().st_size
        return totals

    before = stats(present)

    def refresh(entry: dict) -> dict:
        source = original_root / entry["originalRelative"]
        targets = target_paths(entry)
        old_hashes = {kind: helpers.file_hash(path) if path.exists() else None for kind, path in targets.items()}
        with Image.open(source) as opened:
            profile = opened.info.get("icc_profile", b"")
            if not profile:
                raise ValueError(f"Original has no ICC profile: {source}")
            description = ImageCms.getProfileDescription(ImageCms.ImageCmsProfile(BytesIO(profile))).strip()
            if "srgb" not in description.casefold():
                raise ValueError(f"Unexpected original profile {description}: {source}")
            original = ImageOps.exif_transpose(opened).convert("RGB")
            original_size = original.size
            dimensions = {}
            for kind, short_edge in (("preparedDesktop", 2100), ("preparedMobile", 1080), ("publicThumbnail", 480)):
                size = helpers.scaled_size(original_size, min(short_edge, min(original_size)))
                resized = original.resize(size, Image.Resampling.LANCZOS) if size != original_size else original.copy()
                helpers.save_avif(resized, targets[kind], profile)
                dimensions[kind] = size
        helpers.copy_unchanged(targets["preparedDesktop"], targets["publicDesktop"])
        helpers.copy_unchanged(targets["preparedMobile"], targets["publicMobile"])
        for public, prepared in (("publicDesktop", "preparedDesktop"), ("publicMobile", "preparedMobile")):
            if helpers.file_hash(targets[public]) != helpers.file_hash(targets[prepared]):
                raise ValueError(f"Public and prepared files differ: {source}")
            dimensions[public] = dimensions[prepared]
        hashes = {}
        for kind, path in targets.items():
            with Image.open(path) as image:
                image.load()
                if image.size != dimensions[kind]:
                    raise ValueError(f"Invalid dimensions: {path}")
                if image.info.get("icc_profile", b"") != profile:
                    raise ValueError(f"ICC profile changed: {path}")
                if image.info.get("exif") or image.info.get("xmp"):
                    raise ValueError(f"Unexpected EXIF/XMP: {path}")
            hashes[kind] = helpers.file_hash(path)
        original_hash = source_before[str(source)][2]
        updated = dict(entry)
        updated.update({
            "width": dimensions["publicDesktop"][0], "height": dimensions["publicDesktop"][1],
            "mobileWidth": dimensions["publicMobile"][0], "mobileHeight": dimensions["publicMobile"][1],
            "thumbWidth": dimensions["publicThumbnail"][0], "thumbHeight": dimensions["publicThumbnail"][1],
            "version": original_hash[:12],
        })
        return {"entry": updated, "id": entry["id"], "originalRelative": entry["originalRelative"],
                "originalSha256": original_hash, "profile": description, "originalSize": original_size,
                "dimensions": dimensions, "hashes": hashes,
                "changed": {kind: hashes[kind] != old_hashes[kind] for kind in hashes}}

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as executor:
        results = list(executor.map(refresh, present))
    if helpers.snapshot(source_files) != source_before:
        raise ValueError("An original was changed during conversion")
    # Read afresh so concurrent work on unrelated entries is retained.
    current_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    refreshed_by_id = {result["id"]: result["entry"] for result in results}
    updated_manifest = [refreshed_by_id.get(entry["id"], entry) for entry in current_manifest]
    temporary = manifest_path.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(updated_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(manifest_path)
    if any(entry["id"] == 89 for entry in present) and (root / "src/data/cover.json").exists():
        helpers.prepare_cover(root, True)
    report = {
        "completedAtUtc": datetime.now(timezone.utc).isoformat(), "project": args.project,
        "refreshedPhotos": len(results), "encoding": helpers.ENCODING,
        "targetShortEdges": {"desktop": 2100, "mobile": 1080, "thumbnail": 480}, "upscaling": False,
        "before": before, "after": stats(present),
        "missingOriginalsRetained": [{"id": entry["id"], "path": entry["originalRelative"]} for entry in missing],
        "allOriginalHashesAndTimestampsUnchanged": True, "allImagesDecoded": True,
        "allColorProfilesPreserved": True, "allPublicCopiesByteIdentical": True, "allExifAndXmpAbsent": True,
        "files": [{key: value for key, value in result.items() if key != "entry"} for result in results],
    }
    report_path = root / "output" / "assets" / f"refresh-{args.project}.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "files"}, ensure_ascii=False, indent=2))
    print(f"Report: {report_path}")


if __name__ == "__main__":
    main()
