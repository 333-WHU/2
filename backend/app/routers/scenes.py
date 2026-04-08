from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..db import get_db


router = APIRouter(prefix="/api/scenes", tags=["scenes"])


@router.get("", response_model=list[schemas.SceneRead])
def get_scenes(default_only: bool = False, db: Session = Depends(get_db)) -> list[schemas.SceneRead]:
    return crud.list_scenes(db, default_only=default_only)


@router.get("/default", response_model=schemas.SceneRead)
def get_default_scene(db: Session = Depends(get_db)) -> schemas.SceneRead:
    scene = crud.get_default_scene(db)
    if scene is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Default scene not found")
    return scene


@router.get("/default/assets", response_model=list[schemas.AssetRead])
def get_default_scene_assets(db: Session = Depends(get_db)) -> list[schemas.AssetRead]:
    scene = crud.get_default_scene(db)
    if scene is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Default scene not found")
    return crud.list_scene_assets(scene)


@router.get("/{scene_id}/assets", response_model=list[schemas.AssetRead])
def get_scene_assets(scene_id: int, db: Session = Depends(get_db)) -> list[schemas.AssetRead]:
    scene = crud.get_scene(db, scene_id)
    if scene is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scene not found")
    return crud.list_scene_assets(scene)


@router.post("", response_model=schemas.SceneRead, status_code=status.HTTP_201_CREATED)
def create_scene(scene_in: schemas.SceneCreate, db: Session = Depends(get_db)) -> schemas.SceneRead:
    try:
        return crud.create_scene(db, scene_in)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch("/{scene_id}", response_model=schemas.SceneRead)
def patch_scene(
    scene_id: int,
    scene_in: schemas.SceneUpdate,
    db: Session = Depends(get_db),
) -> schemas.SceneRead:
    scene = crud.get_scene(db, scene_id)
    if scene is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scene not found")

    try:
        return crud.update_scene(db, scene, scene_in)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/{scene_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_scene(scene_id: int, db: Session = Depends(get_db)) -> Response:
    scene = crud.get_scene(db, scene_id)
    if scene is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scene not found")

    crud.delete_scene(db, scene)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
