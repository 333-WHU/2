import json
import hashlib
import math
import shutil
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree

import numpy
from PIL import Image
from tifffile import TiffFile

from .storage import UPLOADS_DIR, resolve_asset_source_path


DERIVED_IMAGERY_DIR = UPLOADS_DIR / "_derived" / "imagery"
DERIVED_IMAGERY_TILE_DIR = UPLOADS_DIR / "_derived" / "imagery_tiles"
GEOTIFF_SUFFIXES = {".tif", ".tiff"}
PREVIEW_CACHE_VERSION = "v3"
PYRAMID_CACHE_VERSION = "v1"
MAX_PREVIEW_DIMENSION = 2048
PYRAMID_TILE_SIZE = 512
PYRAMID_MAX_LEVEL_CAP = 5
PYRAMID_SAMPLE_MULTIPLIER = 2
PATH_FORMATTING_CHARS = {
    ord("\ufeff"): None,
    ord("\u200e"): None,
    ord("\u200f"): None,
    ord("\u202a"): None,
    ord("\u202b"): None,
    ord("\u202c"): None,
    ord("\u202d"): None,
    ord("\u202e"): None,
    ord("\u2066"): None,
    ord("\u2067"): None,
    ord("\u2068"): None,
    ord("\u2069"): None,
}

DERIVED_IMAGERY_DIR.mkdir(parents=True, exist_ok=True)
DERIVED_IMAGERY_TILE_DIR.mkdir(parents=True, exist_ok=True)


class ImageryRenderError(ValueError):
    pass


@dataclass
class ImageryRenderDescriptor:
    preview_path: Path
    west: float
    south: float
    east: float
    north: float
    width: int
    height: int
    source_format: str
    tile_root: Path | None = None
    tile_size: int | None = None
    maximum_level: int | None = None


ManualBounds = tuple[float, float, float, float]


def is_geotiff_path(file_path: str) -> bool:
    return Path(_sanitize_external_path(file_path)).suffix.lower() in GEOTIFF_SUFFIXES


def build_imagery_render_descriptor(
    file_path: str,
    manual_bounds: ManualBounds | None = None,
    *,
    include_tile_pyramid: bool = False,
) -> ImageryRenderDescriptor:
    if not is_geotiff_path(file_path):
        raise ImageryRenderError("Only GeoTIFF imagery is handled by the imagery renderer.")

    source_path = resolve_asset_source_path(_sanitize_external_path(file_path))
    if source_path is None or not source_path.exists() or not source_path.is_file():
        raise ImageryRenderError("Imagery source file is not available.")

    resolved_path = source_path.resolve()
    preview_path = DERIVED_IMAGERY_DIR / f"{_build_artifact_key(resolved_path, PREVIEW_CACHE_VERSION)}.png"
    tile_root: Path | None = None
    tile_size: int | None = None
    maximum_level: int | None = None

    with TiffFile(resolved_path) as tif:
        page = tif.pages.first
        width = int(page.imagewidth)
        height = int(page.imagelength)
        if manual_bounds is not None:
            west, south, east, north = manual_bounds
            _validate_geographic_bounds(west, south, east, north)
        else:
            west, south, east, north = _extract_geographic_bounds_with_fallback(page, width, height, resolved_path)

        if not preview_path.exists():
            preview_path.parent.mkdir(parents=True, exist_ok=True)
            _write_preview_png(resolved_path, width, height, preview_path)

    if include_tile_pyramid:
        tile_root, tile_size, maximum_level = _ensure_imagery_tile_pyramid(resolved_path, width, height)

    return ImageryRenderDescriptor(
        preview_path=preview_path,
        west=west,
        south=south,
        east=east,
        north=north,
        width=width,
        height=height,
        source_format="geotiff",
        tile_root=tile_root,
        tile_size=tile_size,
        maximum_level=maximum_level,
    )


def _sanitize_external_path(file_path: str) -> str:
    return file_path.strip().translate(PATH_FORMATTING_CHARS)


def _build_artifact_key(source_path: Path, version: str) -> str:
    stat = source_path.stat()
    payload = f"{version}:{source_path}:{stat.st_size}:{stat.st_mtime_ns}".encode("utf-8")
    return hashlib.sha1(payload).hexdigest()


def _extract_geographic_bounds_with_fallback(page, width: int, height: int, source_path: Path) -> tuple[float, float, float, float]:
    try:
        return _extract_geographic_bounds(page, width, height)
    except ImageryRenderError as primary_error:
        fallback_errors = [str(primary_error)]
        aux_xml_path = _resolve_aux_xml_path(source_path)
        if aux_xml_path is not None:
            try:
                return _extract_geographic_bounds_from_aux_xml(aux_xml_path, width, height)
            except ImageryRenderError as aux_error:
                fallback_errors.append(f"failed to read sidecar metadata from '{aux_xml_path.name}': {aux_error}")

        world_file_path = _resolve_world_file_path(source_path)
        if world_file_path is not None:
            try:
                return _extract_geographic_bounds_from_world_file(world_file_path, width, height)
            except ImageryRenderError as world_file_error:
                fallback_errors.append(f"failed to read world file '{world_file_path.name}': {world_file_error}")

        raise ImageryRenderError(" ".join(fallback_errors))


def _extract_geographic_bounds(page, width: int, height: int) -> tuple[float, float, float, float]:
    metadata = page.geotiff_tags or {}
    model_type = str(metadata.get("GTModelTypeGeoKey", ""))
    if "Projected" in model_type or "ProjectedCSTypeGeoKey" in metadata or "ProjectionGeoKey" in metadata:
        raise ImageryRenderError("Projected GeoTIFF is not supported yet. Please provide a geographic GeoTIFF in lon/lat.")

    if "ModelTransformation" in metadata:
        west, south, east, north = _bounds_from_model_transformation(metadata["ModelTransformation"], width, height)
    elif "ModelPixelScale" in metadata and "ModelTiepoint" in metadata:
        west, south, east, north = _bounds_from_pixel_scale(metadata["ModelPixelScale"], metadata["ModelTiepoint"], width, height)
    else:
        raise ImageryRenderError("GeoTIFF is missing geographic transform metadata.")

    normalized = (
        min(west, east),
        min(south, north),
        max(west, east),
        max(south, north),
    )
    _validate_geographic_bounds(*normalized)
    return normalized


def _resolve_aux_xml_path(source_path: Path) -> Path | None:
    candidate = Path(f"{source_path}.aux.xml")
    if candidate.exists() and candidate.is_file():
        return candidate
    return None


def _resolve_world_file_path(source_path: Path) -> Path | None:
    suffix = source_path.suffix.lower()
    suffix_without_dot = suffix[1:] if suffix.startswith(".") else suffix
    candidates = [
        source_path.with_suffix(".tfw") if suffix in {".tif", ".tiff"} else None,
        source_path.with_suffix(f".{suffix_without_dot}w") if suffix_without_dot else None,
        source_path.with_name(f"{source_path.name}w"),
        source_path.with_suffix(".wld"),
    ]
    for candidate in candidates:
        if candidate is not None and candidate.exists() and candidate.is_file():
            return candidate
    return None


def _extract_geographic_bounds_from_aux_xml(aux_xml_path: Path, width: int, height: int) -> tuple[float, float, float, float]:
    try:
        root = ElementTree.parse(aux_xml_path).getroot()
    except (ElementTree.ParseError, OSError) as exc:
        raise ImageryRenderError("Auxiliary XML metadata could not be parsed.") from exc

    srs_text = _find_xml_text(root, "SRS")
    if srs_text:
        normalized_srs = srs_text.upper()
        if "PROJCS[" in normalized_srs or "PROJCRS[" in normalized_srs:
            raise ImageryRenderError("Projected sidecar metadata is not supported yet. Please provide lon/lat bounds.")

    geotransform_text = _find_xml_text(root, "GeoTransform")
    if not geotransform_text:
        raise ImageryRenderError("Auxiliary XML is missing GeoTransform metadata.")

    try:
        coefficients = [float(value) for value in geotransform_text.replace(",", " ").split()]
    except ValueError as exc:
        raise ImageryRenderError("Auxiliary XML GeoTransform contains invalid numeric values.") from exc

    if len(coefficients) != 6:
        raise ImageryRenderError("Auxiliary XML GeoTransform must contain 6 coefficients.")

    west, south, east, north = _bounds_from_geotransform(coefficients, width, height)
    normalized = (
        min(west, east),
        min(south, north),
        max(west, east),
        max(south, north),
    )
    _validate_geographic_bounds(*normalized)
    return normalized


def _extract_geographic_bounds_from_world_file(world_file_path: Path, width: int, height: int) -> tuple[float, float, float, float]:
    try:
        coefficients = [
            float(line.strip())
            for line in world_file_path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
    except OSError as exc:
        raise ImageryRenderError("World file could not be read.") from exc
    except ValueError as exc:
        raise ImageryRenderError("World file contains invalid numeric values.") from exc

    if len(coefficients) != 6:
        raise ImageryRenderError("World file must contain 6 coefficients.")

    west, south, east, north = _bounds_from_world_file(coefficients, width, height)
    normalized = (
        min(west, east),
        min(south, north),
        max(west, east),
        max(south, north),
    )
    _validate_geographic_bounds(*normalized)
    return normalized


def _find_xml_text(root: ElementTree.Element, tag_name: str) -> str | None:
    for element in root.iter():
        if _xml_local_name(element.tag) != tag_name:
            continue
        value = (element.text or "").strip()
        if value:
            return value
    return None


def _xml_local_name(tag: str) -> str:
    return tag.split("}", 1)[-1]


def _bounds_from_geotransform(coefficients: list[float], width: int, height: int) -> tuple[float, float, float, float]:
    x0, dx_di, dx_dj, y0, dy_di, dy_dj = coefficients
    corners = [
        (x0, y0),
        (x0 + float(width) * dx_di, y0 + float(width) * dy_di),
        (x0 + float(height) * dx_dj, y0 + float(height) * dy_dj),
        (
            x0 + float(width) * dx_di + float(height) * dx_dj,
            y0 + float(width) * dy_di + float(height) * dy_dj,
        ),
    ]
    xs = [point[0] for point in corners]
    ys = [point[1] for point in corners]
    return min(xs), min(ys), max(xs), max(ys)


def _bounds_from_world_file(coefficients: list[float], width: int, height: int) -> tuple[float, float, float, float]:
    pixel_width, rotation_y, rotation_x, pixel_height, center_x, center_y = coefficients
    return _bounds_from_geotransform(
        [
            center_x - (pixel_width * 0.5) - (rotation_x * 0.5),
            pixel_width,
            rotation_x,
            center_y - (rotation_y * 0.5) - (pixel_height * 0.5),
            rotation_y,
            pixel_height,
        ],
        width,
        height,
    )


def _bounds_from_model_transformation(
    matrix: list[list[float]],
    width: int,
    height: int,
) -> tuple[float, float, float, float]:
    corners = [
        _apply_transform(matrix, 0.0, 0.0),
        _apply_transform(matrix, float(width), 0.0),
        _apply_transform(matrix, 0.0, float(height)),
        _apply_transform(matrix, float(width), float(height)),
    ]
    xs = [point[0] for point in corners]
    ys = [point[1] for point in corners]
    return min(xs), min(ys), max(xs), max(ys)


def _apply_transform(matrix: list[list[float]], i: float, j: float) -> tuple[float, float]:
    x = matrix[0][0] * i + matrix[0][1] * j + matrix[0][3]
    y = matrix[1][0] * i + matrix[1][1] * j + matrix[1][3]
    return float(x), float(y)


def _bounds_from_pixel_scale(
    scale: list[float],
    tiepoint: list[float] | list[list[float]],
    width: int,
    height: int,
) -> tuple[float, float, float, float]:
    tiepoint_values = tiepoint[0] if tiepoint and isinstance(tiepoint[0], list) else tiepoint
    if len(tiepoint_values) < 6 or len(scale) < 2:
        raise ImageryRenderError("GeoTIFF transform metadata is incomplete.")

    i0, j0, _, x0, y0, _ = tiepoint_values[:6]
    scale_x, scale_y = float(scale[0]), float(scale[1])
    west = float(x0) - float(i0) * scale_x
    east = west + float(width) * scale_x
    north = float(y0) + float(j0) * scale_y
    south = north - float(height) * scale_y
    return west, south, east, north


def _validate_geographic_bounds(west: float, south: float, east: float, north: float) -> None:
    if any(math.isnan(value) or math.isinf(value) for value in (west, south, east, north)):
        raise ImageryRenderError("GeoTIFF bounds contain invalid numeric values.")

    if west < -180.0 or east > 180.0 or south < -90.0 or north > 90.0:
        raise ImageryRenderError(
            "GeoTIFF bounds are outside geographic lon/lat range. Projected rasters are not supported yet.",
        )

    if west == east or south == north:
        raise ImageryRenderError("GeoTIFF bounds collapse to an empty rectangle.")


def prepare_imagery_delivery_artifacts(file_path: str) -> None:
    if not is_geotiff_path(file_path):
        return

    build_imagery_render_descriptor(file_path, include_tile_pyramid=True)


def get_imagery_tile_pyramid_metadata(file_path: str) -> tuple[Path, int, int] | None:
    if not is_geotiff_path(file_path):
        return None

    source_path = resolve_asset_source_path(_sanitize_external_path(file_path))
    if source_path is None or not source_path.exists() or not source_path.is_file():
        return None

    pyramid_root = DERIVED_IMAGERY_TILE_DIR / _build_artifact_key(source_path.resolve(), PYRAMID_CACHE_VERSION)
    manifest_path = pyramid_root / "manifest.json"
    if not manifest_path.exists():
        return None

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    return pyramid_root, int(manifest["tile_size"]), int(manifest["maximum_level"])


def _write_preview_png(source_path: Path, width: int, height: int, target_path: Path) -> None:
    data = _open_source_array(source_path)
    image = _render_resampled_image(data, 0, 0, width, height, MAX_PREVIEW_DIMENSION, MAX_PREVIEW_DIMENSION)
    image.save(target_path, format="PNG", optimize=True)


def _ensure_imagery_tile_pyramid(source_path: Path, width: int, height: int) -> tuple[Path, int, int]:
    pyramid_root = DERIVED_IMAGERY_TILE_DIR / _build_artifact_key(source_path, PYRAMID_CACHE_VERSION)
    manifest_path = pyramid_root / "manifest.json"

    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        return pyramid_root, int(manifest["tile_size"]), int(manifest["maximum_level"])

    temp_root = pyramid_root.with_name(f"{pyramid_root.name}.tmp")
    if temp_root.exists():
        shutil.rmtree(temp_root)

    temp_root.mkdir(parents=True, exist_ok=True)
    maximum_level = _compute_pyramid_max_level(width, height)
    data = _open_source_array(source_path)

    try:
        for level in range(maximum_level + 1):
            tiles_per_axis = 1 << level
            for y in range(tiles_per_axis):
                for x in range(tiles_per_axis):
                    tile_path = temp_root / str(level) / str(x) / f"{y}.png"
                    tile_path.parent.mkdir(parents=True, exist_ok=True)
                    tile_bounds = _tile_pixel_bounds(width, height, level, x, y)
                    tile_image = _render_resampled_image(
                        data,
                        tile_bounds[0],
                        tile_bounds[1],
                        tile_bounds[2],
                        tile_bounds[3],
                        PYRAMID_TILE_SIZE,
                        PYRAMID_TILE_SIZE,
                    )
                    tile_image.save(tile_path, format="PNG", optimize=True)

        (temp_root / "manifest.json").write_text(
            json.dumps(
                {
                    "tile_size": PYRAMID_TILE_SIZE,
                    "maximum_level": maximum_level,
                    "width": width,
                    "height": height,
                },
                ensure_ascii=True,
            ),
            encoding="utf-8",
        )

        if pyramid_root.exists():
            shutil.rmtree(pyramid_root)
        temp_root.rename(pyramid_root)
    finally:
        if temp_root.exists():
            shutil.rmtree(temp_root)

    return pyramid_root, PYRAMID_TILE_SIZE, maximum_level


def _compute_pyramid_max_level(width: int, height: int) -> int:
    longest_side = max(width, height)
    if longest_side <= PYRAMID_TILE_SIZE:
        return 0
    return min(PYRAMID_MAX_LEVEL_CAP, int(math.ceil(math.log2(longest_side / PYRAMID_TILE_SIZE))))


def _tile_pixel_bounds(width: int, height: int, level: int, x: int, y: int) -> tuple[int, int, int, int]:
    tiles_per_axis = 1 << level
    left = int(math.floor((x * width) / tiles_per_axis))
    right = int(math.ceil(((x + 1) * width) / tiles_per_axis))
    top = int(math.floor((y * height) / tiles_per_axis))
    bottom = int(math.ceil(((y + 1) * height) / tiles_per_axis))
    return left, top, max(left + 1, right), max(top + 1, bottom)


def _render_resampled_image(
    data: numpy.ndarray,
    left: int,
    top: int,
    right: int,
    bottom: int,
    target_width: int,
    target_height: int,
) -> Image.Image:
    sample = _sample_raster_window(data, left, top, right, bottom, target_width, target_height)
    image = _array_to_image(sample)
    if image.width != target_width or image.height != target_height:
        image = image.resize((target_width, target_height), Image.Resampling.LANCZOS)
    return image


def _open_source_array(source_path: Path) -> numpy.ndarray:
    with TiffFile(source_path) as tif:
        return tif.pages.first.asarray(out="memmap")


def _sample_raster_window(
    data: numpy.ndarray,
    left: int,
    top: int,
    right: int,
    bottom: int,
    target_width: int,
    target_height: int,
) -> numpy.ndarray:
    source_width = max(1, right - left)
    source_height = max(1, bottom - top)
    step_x = max(1, int(math.ceil(source_width / max(1, target_width * PYRAMID_SAMPLE_MULTIPLIER))))
    step_y = max(1, int(math.ceil(source_height / max(1, target_height * PYRAMID_SAMPLE_MULTIPLIER))))
    return numpy.asarray(data[top:bottom:step_y, left:right:step_x])


def _array_to_image(array: numpy.ndarray) -> Image.Image:
    data = numpy.asarray(array)
    if data.ndim > 3:
        data = numpy.squeeze(data)

    if data.ndim == 3 and data.shape[0] in {1, 2, 3, 4} and data.shape[-1] not in {1, 2, 3, 4}:
        data = numpy.moveaxis(data, 0, -1)

    if data.ndim == 2:
        return Image.fromarray(_normalize_band(data), mode="L").convert("RGBA")

    if data.ndim != 3:
        raise ImageryRenderError(f"Unsupported GeoTIFF array shape: {data.shape}")

    channel_count = data.shape[-1]
    if channel_count == 1:
        return Image.fromarray(_normalize_band(data[..., 0]), mode="L").convert("RGBA")

    if channel_count == 2:
        luminance = _normalize_band(data[..., 0])
        alpha = _normalize_band(data[..., 1])
        return Image.merge("LA", (Image.fromarray(luminance, mode="L"), Image.fromarray(alpha, mode="L"))).convert("RGBA")

    if channel_count >= 4:
        rgba = numpy.stack([_normalize_band(data[..., index]) for index in range(4)], axis=-1)
        return Image.fromarray(rgba, mode="RGBA")

    rgb = numpy.stack([_normalize_band(data[..., index]) for index in range(3)], axis=-1)
    return Image.fromarray(rgb, mode="RGB").convert("RGBA")


def _normalize_band(band: numpy.ndarray) -> numpy.ndarray:
    if band.dtype == numpy.uint8:
        return band

    if band.dtype == numpy.bool_:
        return band.astype(numpy.uint8) * 255

    numeric = band.astype(numpy.float32, copy=False)
    finite_mask = numpy.isfinite(numeric)
    if not finite_mask.any():
        return numpy.zeros(numeric.shape, dtype=numpy.uint8)

    finite_values = numeric[finite_mask]
    minimum = float(finite_values.min())
    maximum = float(finite_values.max())

    if math.isclose(minimum, maximum):
        fill = 255 if maximum > 0 else 0
        return numpy.full(numeric.shape, fill, dtype=numpy.uint8)

    scaled = numpy.zeros(numeric.shape, dtype=numpy.float32)
    scaled[finite_mask] = (numeric[finite_mask] - minimum) / (maximum - minimum)
    scaled = numpy.clip(scaled * 255.0, 0.0, 255.0)
    return scaled.astype(numpy.uint8)
