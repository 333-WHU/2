from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from . import models, schemas
from .storage import delete_uploaded_file


def list_assets(
    db: Session,
    search: str | None = None,
    asset_type: str | None = None,
    enabled: bool | None = None,
) -> list[models.Asset]:
    query = select(models.Asset).order_by(models.Asset.updated_at.desc(), models.Asset.id.desc())

    if search:
        pattern = f"%{search.strip()}%"
        query = query.where(
            or_(
                models.Asset.name.ilike(pattern),
                models.Asset.description.ilike(pattern),
                models.Asset.file_path.ilike(pattern),
            ),
        )

    if asset_type:
        query = query.where(models.Asset.type == asset_type)

    if enabled is not None:
        query = query.where(models.Asset.enabled.is_(enabled))

    return list(db.scalars(query))


def get_asset(db: Session, asset_id: int) -> models.Asset | None:
    return db.get(models.Asset, asset_id)


def create_asset(db: Session, asset_in: schemas.AssetCreate) -> models.Asset:
    asset = models.Asset(**asset_in.model_dump())
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def update_asset(db: Session, asset: models.Asset, asset_in: schemas.AssetUpdate) -> models.Asset:
    for field_name, value in asset_in.model_dump(exclude_unset=True).items():
        setattr(asset, field_name, value)

    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def bulk_set_assets_enabled(db: Session, asset_ids: list[int], enabled: bool) -> list[models.Asset]:
    if not asset_ids:
        return []

    assets = resolve_assets(db, asset_ids)
    for asset in assets:
        asset.enabled = enabled
        db.add(asset)

    db.commit()
    for asset in assets:
        db.refresh(asset)
    return assets


def delete_asset(db: Session, asset: models.Asset, delete_file: bool = False) -> schemas.AssetDeleteResult:
    file_deleted = delete_uploaded_file(asset.file_path) if delete_file else False
    asset_id = asset.id
    file_path = asset.file_path
    db.delete(asset)
    db.commit()
    return schemas.AssetDeleteResult(
        asset_id=asset_id,
        deleted=True,
        delete_file=delete_file,
        file_deleted=file_deleted,
        file_path=file_path,
    )


def list_scenes(db: Session, default_only: bool = False) -> list[models.Scene]:
    query = select(models.Scene).order_by(
        models.Scene.is_default.desc(),
        models.Scene.updated_at.desc(),
        models.Scene.id.desc(),
    )
    if default_only:
        query = query.where(models.Scene.is_default.is_(True))
    return list(db.scalars(query))


def get_scene(db: Session, scene_id: int) -> models.Scene | None:
    return db.get(models.Scene, scene_id)


def get_default_scene(db: Session) -> models.Scene | None:
    return db.scalar(
        select(models.Scene)
        .where(models.Scene.is_default.is_(True))
        .order_by(models.Scene.updated_at.desc(), models.Scene.id.desc()),
    )


def list_scene_assets(scene: models.Scene, enabled_only: bool = True) -> list[models.Asset]:
    assets = list(scene.assets)
    if enabled_only:
        return [asset for asset in assets if asset.enabled]
    return assets


def resolve_assets(db: Session, asset_ids: list[int]) -> list[models.Asset]:
    if not asset_ids:
        return []

    unique_ids = list(dict.fromkeys(asset_ids))
    assets = list(db.scalars(select(models.Asset).where(models.Asset.id.in_(unique_ids))))
    found_ids = {asset.id for asset in assets}
    missing_ids = [asset_id for asset_id in unique_ids if asset_id not in found_ids]

    if missing_ids:
        raise ValueError(f"Missing assets: {missing_ids}")

    asset_map = {asset.id: asset for asset in assets}
    return [asset_map[asset_id] for asset_id in unique_ids]


def create_scene(db: Session, scene_in: schemas.SceneCreate) -> models.Scene:
    scene = models.Scene(
        name=scene_in.name,
        description=scene_in.description,
        is_default=scene_in.is_default,
    )
    scene.assets = resolve_assets(db, scene_in.asset_ids)

    if scene.is_default:
        clear_default_scene(db)
    elif get_default_scene(db) is None:
        scene.is_default = True

    db.add(scene)
    db.commit()
    db.refresh(scene)
    return scene


def update_scene(db: Session, scene: models.Scene, scene_in: schemas.SceneUpdate) -> models.Scene:
    payload = scene_in.model_dump(exclude_unset=True)
    asset_ids = payload.pop("asset_ids", None)
    requested_default = payload.pop("is_default", None)
    was_default = scene.is_default

    for field_name, value in payload.items():
        setattr(scene, field_name, value)

    if requested_default is True:
        clear_default_scene(db)
        scene.is_default = True
    elif requested_default is False:
        scene.is_default = False

    if asset_ids is not None:
        scene.assets = resolve_assets(db, asset_ids)

    if not scene.is_default:
        current_default = get_default_scene(db)
        if current_default is None or (was_default and current_default.id == scene.id):
            fallback_scene = db.scalar(
                select(models.Scene)
                .where(models.Scene.id != scene.id)
                .order_by(models.Scene.updated_at.desc(), models.Scene.id.desc()),
            )
            if fallback_scene is None:
                scene.is_default = True
            else:
                fallback_scene.is_default = True
                db.add(fallback_scene)

    db.add(scene)
    db.commit()
    db.refresh(scene)
    return scene


def delete_scene(db: Session, scene: models.Scene) -> None:
    was_default = scene.is_default
    scene_id = scene.id
    db.delete(scene)
    db.commit()
    if was_default:
        fallback_scene = db.scalar(
            select(models.Scene)
            .where(models.Scene.id != scene_id)
            .order_by(models.Scene.updated_at.desc(), models.Scene.id.desc()),
        )
        if fallback_scene is not None:
            fallback_scene.is_default = True
            db.add(fallback_scene)
            db.commit()


def clear_default_scene(db: Session) -> None:
    default_scenes = list(db.scalars(select(models.Scene).where(models.Scene.is_default.is_(True))))
    for item in default_scenes:
        item.is_default = False
        db.add(item)
