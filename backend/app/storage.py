from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile

from .models import AssetType


APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
UPLOADS_DIR = BACKEND_DIR / "uploads"
STATIC_DIR = APP_DIR / "static"
MAX_UPLOAD_SIZE_BYTES = 512 * 1024 * 1024

ALLOWED_EXTENSIONS: dict[str, set[str]] = {
    AssetType.TERRAIN.value: {".tif", ".tiff", ".img", ".terrain"},
    AssetType.IMAGERY.value: {".png", ".jpg", ".jpeg", ".webp", ".mbtiles", ".json", ".tif", ".tiff"},
    AssetType.TILES_3D.value: {".json", ".3tz", ".b3dm", ".cmpt", ".glb"},
    AssetType.MODEL.value: {".glb", ".gltf", ".obj", ".fbx"},
}

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
STATIC_DIR.mkdir(parents=True, exist_ok=True)


class StorageValidationError(ValueError):
    pass


@dataclass
class SavedUploadFile:
    file_path: str
    filename: str
    content_type: str | None
    size: int


@dataclass
class AssetFileDescriptor:
    file_path: str
    absolute_path: str | None
    exists: bool
    size: int
    is_uploaded_file: bool


@dataclass
class AssetContentLocation:
    root_dir: Path
    entry_path: Path


def get_allowed_extensions(asset_type: str | None = None) -> list[str]:
    if asset_type:
        return sorted(ALLOWED_EXTENSIONS.get(asset_type, set()))

    merged: set[str] = set()
    for suffixes in ALLOWED_EXTENSIONS.values():
        merged.update(suffixes)
    return sorted(merged)


def describe_upload_rules(asset_type: str | None = None) -> str:
    suffixes = get_allowed_extensions(asset_type)
    if not suffixes:
        return "No upload rules are registered for this asset type."

    return ", ".join(suffixes)


def _normalized_suffix(filename: str) -> str:
    return Path(filename).suffix.lower()


def _measure_upload_size(upload_file: UploadFile) -> int:
    current_position = upload_file.file.tell()
    upload_file.file.seek(0, 2)
    size = upload_file.file.tell()
    upload_file.file.seek(current_position)
    return size


def validate_upload_file(upload_file: UploadFile, asset_type: str | None = None) -> int:
    filename = (upload_file.filename or "").strip()
    if not filename:
        raise StorageValidationError("Filename is required.")

    suffix = _normalized_suffix(filename)
    allowed_extensions = set(get_allowed_extensions(asset_type))

    if suffix not in allowed_extensions:
        raise StorageValidationError(
            f"Unsupported file extension '{suffix or '[none]'}'. Allowed: {', '.join(sorted(allowed_extensions))}",
        )

    size = _measure_upload_size(upload_file)
    if size <= 0:
        raise StorageValidationError("Uploaded file is empty.")

    if size > MAX_UPLOAD_SIZE_BYTES:
        raise StorageValidationError(
            f"Uploaded file exceeds the {MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MB limit.",
        )

    upload_file.file.seek(0)
    return size


def save_upload_file(upload_file: UploadFile, asset_type: str | None = None) -> SavedUploadFile:
    size = validate_upload_file(upload_file, asset_type)
    suffix = _normalized_suffix(upload_file.filename or "")
    file_name = f"{uuid4().hex}{suffix}"
    target_path = UPLOADS_DIR / file_name

    with target_path.open("wb") as buffer:
        while True:
            chunk = upload_file.file.read(1024 * 1024)
            if not chunk:
                break
            buffer.write(chunk)

    return SavedUploadFile(
        file_path=f"/uploads/{file_name}",
        filename=upload_file.filename or file_name,
        content_type=upload_file.content_type,
        size=size,
    )


def resolve_uploaded_file_path(file_path: str) -> Path | None:
    normalized = file_path.strip()
    if not normalized.startswith("/uploads/"):
        return None

    candidate = (UPLOADS_DIR / normalized.removeprefix("/uploads/")).resolve()
    try:
        candidate.relative_to(UPLOADS_DIR.resolve())
    except ValueError:
        return None
    return candidate


def resolve_asset_source_path(file_path: str) -> Path | None:
    upload_path = resolve_uploaded_file_path(file_path)
    if upload_path is not None:
        return upload_path

    candidate = Path(file_path)
    if candidate.is_absolute():
        return candidate

    return None


def describe_asset_file(file_path: str) -> AssetFileDescriptor:
    source_path = resolve_asset_source_path(file_path)
    if source_path is not None:
        exists = source_path.exists()
        size = source_path.stat().st_size if exists else 0
        return AssetFileDescriptor(
            file_path=file_path,
            absolute_path=str(source_path),
            exists=exists,
            size=size,
            is_uploaded_file=source_path.is_relative_to(UPLOADS_DIR.resolve()) if exists else str(source_path).startswith(str(UPLOADS_DIR.resolve())),
        )

    return AssetFileDescriptor(
        file_path=file_path,
        absolute_path=None,
        exists=False,
        size=0,
        is_uploaded_file=False,
    )


def resolve_asset_content_location(file_path: str, asset_type: str) -> AssetContentLocation | None:
    source_path = resolve_asset_source_path(file_path)
    if source_path is None or not source_path.exists():
        return None

    if source_path.is_file():
        if asset_type == AssetType.TERRAIN.value and source_path.name == "layer.json":
            return AssetContentLocation(
                root_dir=source_path.parent.resolve(),
                entry_path=source_path.resolve(),
            )
        return AssetContentLocation(
            root_dir=source_path.parent.resolve(),
            entry_path=source_path.resolve(),
        )

    directory = source_path.resolve()
    if asset_type == AssetType.TERRAIN.value:
        layer_path = directory / "layer.json"
        if layer_path.exists():
            return AssetContentLocation(
                root_dir=directory,
                entry_path=layer_path.resolve(),
            )

    if asset_type == AssetType.TILES_3D.value:
        tileset_path = directory / "tileset.json"
        if tileset_path.exists():
            return AssetContentLocation(
                root_dir=directory,
                entry_path=tileset_path.resolve(),
            )

    if asset_type == AssetType.MODEL.value:
        for suffix in (".glb", ".gltf", ".obj", ".fbx"):
            matches = sorted(directory.glob(f"*{suffix}"))
            if matches:
                return AssetContentLocation(
                    root_dir=directory,
                    entry_path=matches[0].resolve(),
                )

    return None


def delete_uploaded_file(file_path: str) -> bool:
    upload_path = resolve_uploaded_file_path(file_path)
    if upload_path is None or not upload_path.exists():
        return False

    upload_path.unlink()
    return True
