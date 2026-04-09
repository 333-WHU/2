from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..db import get_db
from ..imagery import (
    ImageryRenderError,
    build_imagery_render_descriptor,
    get_imagery_tile_pyramid_metadata,
    is_geotiff_path,
)
from ..storage import describe_asset_file, resolve_asset_content_location


router = APIRouter(prefix="/api/assets", tags=["assets"])


def resolve_manual_imagery_bounds(asset) -> tuple[float, float, float, float] | None:
    values = [
        getattr(asset, "manual_west", None),
        getattr(asset, "manual_south", None),
        getattr(asset, "manual_east", None),
        getattr(asset, "manual_north", None),
    ]
    if all(value is None for value in values):
        return None
    if any(value is None for value in values):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Manual imagery bounds must include west, south, east, and north together.",
        )
    west, south, east, north = (float(value) for value in values)
    return west, south, east, north


@router.get("", response_model=list[schemas.AssetRead])
def get_assets(
    q: str | None = Query(default=None),
    type: str | None = Query(default=None),
    enabled: bool | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[schemas.AssetRead]:
    return crud.list_assets(db, search=q, asset_type=type, enabled=enabled)


@router.get("/{asset_id}", response_model=schemas.AssetDetailRead)
def get_asset_detail(asset_id: int, db: Session = Depends(get_db)) -> schemas.AssetDetailRead:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    descriptor = describe_asset_file(asset.file_path)
    payload = schemas.AssetRead.model_validate(asset).model_dump()
    return schemas.AssetDetailRead(
        **payload,
        file_exists=descriptor.exists,
        is_uploaded_file=descriptor.is_uploaded_file,
        absolute_path=descriptor.absolute_path,
    )


@router.get("/{asset_id}/imagery-config")
def get_asset_imagery_config(asset_id: int, db: Session = Depends(get_db)):
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    if asset.type != "imagery":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Asset is not an imagery dataset")

    if not is_geotiff_path(asset.file_path):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Imagery config is only available for GeoTIFF assets")

    try:
        descriptor = build_imagery_render_descriptor(asset.file_path, resolve_manual_imagery_bounds(asset))
    except ImageryRenderError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    pyramid_metadata = get_imagery_tile_pyramid_metadata(asset.file_path)
    if pyramid_metadata is not None:
        _, tile_size, maximum_level = pyramid_metadata
        return {
            "kind": "xyz",
            "source_format": descriptor.source_format,
            "width": descriptor.width,
            "height": descriptor.height,
            "url_path": f"/api/assets/{asset_id}/imagery-tiles/{{z}}/{{x}}/{{y}}.png",
            "tile_size": tile_size,
            "maximum_level": maximum_level,
            "rectangle": {
                "west": descriptor.west,
                "south": descriptor.south,
                "east": descriptor.east,
                "north": descriptor.north,
            },
        }

    return {
        "kind": "singleTile",
        "source_format": descriptor.source_format,
        "width": descriptor.width,
        "height": descriptor.height,
        "url_path": f"/api/assets/{asset_id}/imagery-preview",
        "rectangle": {
            "west": descriptor.west,
            "south": descriptor.south,
            "east": descriptor.east,
            "north": descriptor.north,
        },
    }


@router.get("/{asset_id}/imagery-tiles/{level}/{x}/{y}.png", include_in_schema=False)
def get_asset_imagery_tile(asset_id: int, level: int, x: int, y: int, db: Session = Depends(get_db)):
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    if asset.type != "imagery":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Asset is not an imagery dataset")

    try:
        pyramid_metadata = get_imagery_tile_pyramid_metadata(asset.file_path)
    except ImageryRenderError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    if pyramid_metadata is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Imagery tile pyramid is not available")

    tile_root, _, maximum_level = pyramid_metadata

    if level < 0 or level > maximum_level or x < 0 or y < 0 or x >= (1 << level) or y >= (1 << level):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Imagery tile not found")

    tile_path = tile_root / str(level) / str(x) / f"{y}.png"
    if not tile_path.exists() or not tile_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Imagery tile not found")

    return FileResponse(path=str(tile_path), filename=tile_path.name)


@router.get("/{asset_id}/imagery-preview", include_in_schema=False)
def get_asset_imagery_preview(asset_id: int, db: Session = Depends(get_db)):
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    if asset.type != "imagery":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Asset is not an imagery dataset")

    try:
        descriptor = build_imagery_render_descriptor(asset.file_path, resolve_manual_imagery_bounds(asset))
    except ImageryRenderError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    return FileResponse(path=str(descriptor.preview_path), filename=f"{Path(asset.file_path).stem}.png")


@router.get("/{asset_id}/content", include_in_schema=False)
@router.get("/{asset_id}/content/{content_path:path}", include_in_schema=False)
def get_asset_content(
    asset_id: int,
    content_path: str = "",
    db: Session = Depends(get_db),
):
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    location = resolve_asset_content_location(asset.file_path, asset.type)
    if location is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset file is not available")

    root_dir = location.root_dir.resolve()
    entry_path = location.entry_path.resolve()

    if not content_path:
        return RedirectResponse(url=f"/api/assets/{asset_id}/content/{entry_path.name}", status_code=status.HTTP_307_TEMPORARY_REDIRECT)

    target_path = (root_dir / content_path).resolve()
    try:
        target_path.relative_to(root_dir)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden asset path") from exc

    if not target_path.exists() or not target_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset content not found")

    return FileResponse(path=str(target_path), filename=Path(content_path).name)


@router.post("", response_model=schemas.AssetRead, status_code=status.HTTP_201_CREATED)
def create_asset(asset_in: schemas.AssetCreate, db: Session = Depends(get_db)) -> schemas.AssetRead:
    return crud.create_asset(db, asset_in)


@router.patch("/{asset_id}", response_model=schemas.AssetRead)
def patch_asset(
    asset_id: int,
    asset_in: schemas.AssetUpdate,
    db: Session = Depends(get_db),
) -> schemas.AssetRead:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    return crud.update_asset(db, asset, asset_in)


@router.patch("/bulk/state", response_model=list[schemas.AssetRead])
def patch_asset_state_bulk(
    payload: schemas.AssetBulkStateUpdate,
    db: Session = Depends(get_db),
) -> list[schemas.AssetRead]:
    try:
        return crud.bulk_set_assets_enabled(db, payload.asset_ids, payload.enabled)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/{asset_id}", response_model=schemas.AssetDeleteResult)
def remove_asset(
    asset_id: int,
    delete_file: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> schemas.AssetDeleteResult:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    return crud.delete_asset(db, asset, delete_file=delete_file)
