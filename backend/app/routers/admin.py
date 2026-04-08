import os
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.templating import Jinja2Templates
from pydantic import ValidationError
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..db import get_db
from ..models import AssetType, ImportanceLevel
from ..storage import (
    APP_DIR,
    StorageValidationError,
    describe_asset_file,
    describe_upload_rules,
    save_upload_file,
)


FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
templates = Jinja2Templates(directory=str(APP_DIR / "templates"))
router = APIRouter(tags=["admin"])


ASSET_TYPES = [item.value for item in AssetType]
IMPORTANCE_LEVELS = [item.value for item in ImportanceLevel]
UPLOAD_RULES_BY_TYPE = {asset_type: describe_upload_rules(asset_type) for asset_type in ASSET_TYPES}


def checkbox_value(value: str | None) -> bool:
    return value == "on"


def notice_from_request(request: Request) -> str | None:
    return request.query_params.get("notice")


def build_redirect(url: str, notice: str | None = None) -> RedirectResponse:
    if notice:
        separator = "&" if "?" in url else "?"
        url = f"{url}{separator}notice={quote(notice)}"
    return RedirectResponse(url=url, status_code=303)


def asset_to_form(asset: object | None = None) -> dict[str, object]:
    if asset is None:
        return {
            "name": "",
            "type": AssetType.IMAGERY.value,
            "file_path": "",
            "description": "",
            "importance_level": ImportanceLevel.MEDIUM.value,
            "original_filename": "",
            "content_type": "",
            "file_size": 0,
            "enabled": True,
            "visible_by_default": True,
        }

    return {
        "name": getattr(asset, "name", ""),
        "type": getattr(asset, "type", AssetType.IMAGERY.value),
        "file_path": getattr(asset, "file_path", ""),
        "description": getattr(asset, "description", ""),
        "importance_level": getattr(asset, "importance_level", ImportanceLevel.MEDIUM.value),
        "original_filename": getattr(asset, "original_filename", ""),
        "content_type": getattr(asset, "content_type", ""),
        "file_size": getattr(asset, "file_size", 0),
        "enabled": getattr(asset, "enabled", True),
        "visible_by_default": getattr(asset, "visible_by_default", True),
    }


def scene_to_form(scene: object | None = None) -> dict[str, object]:
    if scene is None:
        return {
            "name": "",
            "description": "",
            "is_default": False,
            "asset_ids": [],
        }

    return {
        "name": getattr(scene, "name", ""),
        "description": getattr(scene, "description", ""),
        "is_default": getattr(scene, "is_default", False),
        "asset_ids": list(getattr(scene, "asset_ids", [])),
    }


def status_to_enabled(value: str) -> bool | None:
    if value == "enabled":
        return True
    if value == "disabled":
        return False
    return None


def describe_size(size: int) -> str:
    if size <= 0:
        return "0 B"
    units = ["B", "KB", "MB", "GB"]
    value = float(size)
    for unit in units:
        if value < 1024 or unit == units[-1]:
            return f"{value:.1f} {unit}" if unit != "B" else f"{int(value)} {unit}"
        value /= 1024
    return f"{size} B"


def render_asset_form(
    request: Request,
    *,
    title: str,
    form_action: str,
    asset: dict[str, object],
    is_edit: bool,
    error: str | None,
    notice: str | None,
    status_code: int = 200,
) -> HTMLResponse:
    return templates.TemplateResponse(
        "admin/asset_form.html",
        {
            "request": request,
            "title": title,
            "form_action": form_action,
            "asset": asset,
            "asset_types": ASSET_TYPES,
            "importance_levels": IMPORTANCE_LEVELS,
            "upload_rules_by_type": UPLOAD_RULES_BY_TYPE,
            "upload_rules_summary": describe_upload_rules(),
            "is_edit": is_edit,
            "error": error,
            "notice": notice,
            "frontend_url": FRONTEND_URL,
        },
        status_code=status_code,
    )


def render_scene_form(
    request: Request,
    *,
    title: str,
    form_action: str,
    scene: dict[str, object],
    assets: list[object],
    is_edit: bool,
    error: str | None,
    notice: str | None,
    status_code: int = 200,
) -> HTMLResponse:
    return templates.TemplateResponse(
        "admin/scene_form.html",
        {
            "request": request,
            "title": title,
            "form_action": form_action,
            "scene": scene,
            "assets": assets,
            "is_edit": is_edit,
            "error": error,
            "notice": notice,
            "frontend_url": FRONTEND_URL,
        },
        status_code=status_code,
    )


async def build_asset_form_payload(
    *,
    name: str,
    asset_type: str,
    file_path: str,
    description: str,
    importance_level: str,
    enabled: str | None,
    visible_by_default: str | None,
    upload_file: UploadFile | None,
    existing_asset: object | None = None,
) -> dict[str, object]:
    final_file_path = file_path.strip() or getattr(existing_asset, "file_path", "")
    original_filename = getattr(existing_asset, "original_filename", "") or Path(final_file_path).name
    content_type = getattr(existing_asset, "content_type", "")
    file_size = getattr(existing_asset, "file_size", 0)

    if upload_file and upload_file.filename:
        saved = save_upload_file(upload_file, asset_type=asset_type)
        final_file_path = saved.file_path
        original_filename = saved.filename
        content_type = saved.content_type or ""
        file_size = saved.size

    if not final_file_path:
        raise StorageValidationError("保存模型前，请提供已有文件路径或上传本地文件。")

    return {
        "name": name,
        "type": asset_type,
        "file_path": final_file_path,
        "description": description,
        "importance_level": importance_level,
        "original_filename": original_filename,
        "content_type": content_type,
        "file_size": file_size,
        "enabled": checkbox_value(enabled),
        "visible_by_default": checkbox_value(visible_by_default),
    }


@router.get("/admin", include_in_schema=False)
def admin_root() -> RedirectResponse:
    return RedirectResponse(url="/admin/assets", status_code=303)


@router.get(
    "/admin/assets",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_assets_list",
)
def admin_assets_list(
    request: Request,
    q: str = "",
    type: str = "all",
    status_filter: str = "all",
    db: Session = Depends(get_db),
) -> HTMLResponse:
    enabled = status_to_enabled(status_filter)
    assets = crud.list_assets(db, search=q or None, asset_type=None if type == "all" else type, enabled=enabled)
    return templates.TemplateResponse(
        "admin/assets_list.html",
        {
            "request": request,
            "assets": assets,
            "frontend_url": FRONTEND_URL,
            "error": None,
            "notice": notice_from_request(request),
            "filters": {
                "q": q,
                "type": type,
                "status_filter": status_filter,
            },
            "asset_types": ASSET_TYPES,
        },
    )


@router.post("/admin/assets/bulk-toggle", include_in_schema=False)
def admin_assets_bulk_toggle(
    asset_ids: list[int] | None = Form(None),
    enabled: str = Form(...),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    selected_ids = asset_ids or []
    if not selected_ids:
        return build_redirect("/admin/assets", "批量更新前，请先选择至少一个模型。")

    crud.bulk_set_assets_enabled(db, selected_ids, enabled == "true")
    action = "启用" if enabled == "true" else "禁用"
    return build_redirect("/admin/assets", f"批量更新完成：{len(selected_ids)} 个模型已{action}。")


@router.get(
    "/admin/assets/new",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_asset_new",
)
def admin_asset_new(request: Request) -> HTMLResponse:
    return render_asset_form(
        request,
        title="新建模型",
        form_action="/admin/assets/new",
        asset=asset_to_form(),
        is_edit=False,
        error=None,
        notice=notice_from_request(request),
    )


@router.post("/admin/assets/new", include_in_schema=False)
async def admin_asset_create(
    request: Request,
    name: str = Form(...),
    type: str = Form(...),
    file_path: str = Form(""),
    description: str = Form(""),
    importance_level: str = Form(ImportanceLevel.MEDIUM.value),
    enabled: str | None = Form(None),
    visible_by_default: str | None = Form(None),
    upload_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
) -> Response:
    try:
        form_payload = await build_asset_form_payload(
            name=name,
            asset_type=type,
            file_path=file_path,
            description=description,
            importance_level=importance_level,
            enabled=enabled,
            visible_by_default=visible_by_default,
            upload_file=upload_file,
        )
        asset_in = schemas.AssetCreate(**form_payload)
        crud.create_asset(db, asset_in)
        return build_redirect("/admin/assets", f"模型“{name}”创建成功。")
    except (ValidationError, StorageValidationError) as exc:
        asset_form = {
            **asset_to_form(),
            "name": name,
            "type": type,
            "file_path": file_path.strip(),
            "description": description,
            "importance_level": importance_level,
            "enabled": checkbox_value(enabled),
            "visible_by_default": checkbox_value(visible_by_default),
        }
        return render_asset_form(
            request,
            title="新建模型",
            form_action="/admin/assets/new",
            asset=asset_form,
            is_edit=False,
            error=str(exc),
            notice=None,
            status_code=400,
        )


@router.get(
    "/admin/assets/{asset_id}",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_asset_detail",
)
def admin_asset_detail(asset_id: int, request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        return templates.TemplateResponse(
            "admin/asset_detail.html",
            {
                "request": request,
                "asset": None,
                "file_info": None,
                "error": "模型不存在。",
                "notice": None,
                "frontend_url": FRONTEND_URL,
            },
            status_code=404,
        )

    file_info = describe_asset_file(asset.file_path)
    return templates.TemplateResponse(
        "admin/asset_detail.html",
        {
            "request": request,
            "asset": asset,
            "file_info": file_info,
            "file_size_label": describe_size(file_info.size or asset.file_size),
            "error": None,
            "notice": notice_from_request(request),
            "frontend_url": FRONTEND_URL,
        },
    )


@router.get(
    "/admin/assets/{asset_id}/edit",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_asset_edit",
)
def admin_asset_edit(asset_id: int, request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        return render_asset_form(
            request,
            title="模型不存在",
            form_action="#",
            asset=asset_to_form(),
            is_edit=True,
            error="模型不存在。",
            notice=None,
            status_code=404,
        )

    return render_asset_form(
        request,
        title=f"编辑模型 #{asset.id}",
        form_action=f"/admin/assets/{asset.id}/edit",
        asset=asset_to_form(asset),
        is_edit=True,
        error=None,
        notice=notice_from_request(request),
    )


@router.post("/admin/assets/{asset_id}/edit", include_in_schema=False)
async def admin_asset_update(
    asset_id: int,
    request: Request,
    name: str = Form(...),
    type: str = Form(...),
    file_path: str = Form(""),
    description: str = Form(""),
    importance_level: str = Form(ImportanceLevel.MEDIUM.value),
    enabled: str | None = Form(None),
    visible_by_default: str | None = Form(None),
    upload_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
) -> Response:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        return render_asset_form(
            request,
            title="模型不存在",
            form_action="#",
            asset=asset_to_form(),
            is_edit=True,
            error="模型不存在。",
            notice=None,
            status_code=404,
        )

    try:
        form_payload = await build_asset_form_payload(
            name=name,
            asset_type=type,
            file_path=file_path,
            description=description,
            importance_level=importance_level,
            enabled=enabled,
            visible_by_default=visible_by_default,
            upload_file=upload_file,
            existing_asset=asset,
        )
        asset_in = schemas.AssetUpdate(**form_payload)
        crud.update_asset(db, asset, asset_in)
        return build_redirect("/admin/assets", f"模型“{name}”更新成功。")
    except (ValidationError, StorageValidationError) as exc:
        asset_form = {
            **asset_to_form(asset),
            "name": name,
            "type": type,
            "file_path": file_path.strip() or asset.file_path,
            "description": description,
            "importance_level": importance_level,
            "enabled": checkbox_value(enabled),
            "visible_by_default": checkbox_value(visible_by_default),
        }
        return render_asset_form(
            request,
            title=f"编辑模型 #{asset.id}",
            form_action=f"/admin/assets/{asset.id}/edit",
            asset=asset_form,
            is_edit=True,
            error=str(exc),
            notice=None,
            status_code=400,
        )


@router.post("/admin/assets/{asset_id}/delete", include_in_schema=False)
def admin_asset_delete(
    asset_id: int,
    delete_mode: str = Form("record"),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    asset = crud.get_asset(db, asset_id)
    if asset is None:
        return build_redirect("/admin/assets", "模型不存在。")

    result = crud.delete_asset(db, asset, delete_file=delete_mode == "file")
    if delete_mode == "file" and not result.file_deleted:
        return build_redirect(
            "/admin/assets",
            f"模型记录已删除，但未删除对应的物理上传文件：{result.file_path}。",
        )

    return build_redirect("/admin/assets", f"模型“{asset.name}”已删除。")


@router.get(
    "/admin/scenes",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_scenes_list",
)
def admin_scenes_list(request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    return templates.TemplateResponse(
        "admin/scenes_list.html",
        {
            "request": request,
            "scenes": crud.list_scenes(db),
            "frontend_url": FRONTEND_URL,
            "error": None,
            "notice": notice_from_request(request),
        },
    )


@router.get(
    "/admin/scenes/new",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_scene_new",
)
def admin_scene_new(request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    return render_scene_form(
        request,
        title="新建场景",
        form_action="/admin/scenes/new",
        scene=scene_to_form(),
        assets=crud.list_assets(db),
        is_edit=False,
        error=None,
        notice=notice_from_request(request),
    )


@router.post("/admin/scenes/new", include_in_schema=False)
async def admin_scene_create(
    request: Request,
    name: str = Form(...),
    description: str = Form(""),
    is_default: str | None = Form(None),
    asset_ids: list[int] | None = Form(None),
    db: Session = Depends(get_db),
) -> Response:
    form_payload = {
        "name": name,
        "description": description,
        "is_default": checkbox_value(is_default),
        "asset_ids": asset_ids or [],
    }

    try:
        scene_in = schemas.SceneCreate(**form_payload)
        crud.create_scene(db, scene_in)
        return build_redirect("/admin/scenes", f"场景“{name}”创建成功。")
    except (ValidationError, ValueError) as exc:
        return render_scene_form(
            request,
            title="新建场景",
            form_action="/admin/scenes/new",
            scene=form_payload,
            assets=crud.list_assets(db),
            is_edit=False,
            error=str(exc),
            notice=None,
            status_code=400,
        )


@router.get(
    "/admin/scenes/{scene_id}/edit",
    response_class=HTMLResponse,
    include_in_schema=False,
    name="admin_scene_edit",
)
def admin_scene_edit(scene_id: int, request: Request, db: Session = Depends(get_db)) -> HTMLResponse:
    scene = crud.get_scene(db, scene_id)
    if scene is None:
        return render_scene_form(
            request,
            title="场景不存在",
            form_action="#",
            scene=scene_to_form(),
            assets=crud.list_assets(db),
            is_edit=True,
            error="场景不存在。",
            notice=None,
            status_code=404,
        )

    return render_scene_form(
        request,
        title=f"编辑场景 #{scene.id}",
        form_action=f"/admin/scenes/{scene.id}/edit",
        scene=scene_to_form(scene),
        assets=crud.list_assets(db),
        is_edit=True,
        error=None,
        notice=notice_from_request(request),
    )


@router.post("/admin/scenes/{scene_id}/edit", include_in_schema=False)
async def admin_scene_update(
    scene_id: int,
    request: Request,
    name: str = Form(...),
    description: str = Form(""),
    is_default: str | None = Form(None),
    asset_ids: list[int] | None = Form(None),
    db: Session = Depends(get_db),
) -> Response:
    scene = crud.get_scene(db, scene_id)
    if scene is None:
        return render_scene_form(
            request,
            title="场景不存在",
            form_action="#",
            scene=scene_to_form(),
            assets=crud.list_assets(db),
            is_edit=True,
            error="场景不存在。",
            notice=None,
            status_code=404,
        )

    form_payload = {
        "name": name,
        "description": description,
        "is_default": checkbox_value(is_default),
        "asset_ids": asset_ids or [],
    }

    try:
        scene_in = schemas.SceneUpdate(**form_payload)
        crud.update_scene(db, scene, scene_in)
        return build_redirect("/admin/scenes", f"场景“{name}”更新成功。")
    except (ValidationError, ValueError) as exc:
        return render_scene_form(
            request,
            title=f"编辑场景 #{scene.id}",
            form_action=f"/admin/scenes/{scene.id}/edit",
            scene=form_payload,
            assets=crud.list_assets(db),
            is_edit=True,
            error=str(exc),
            notice=None,
            status_code=400,
        )


@router.post("/admin/scenes/{scene_id}/delete", include_in_schema=False)
def admin_scene_delete(scene_id: int, db: Session = Depends(get_db)) -> RedirectResponse:
    scene = crud.get_scene(db, scene_id)
    if scene is not None:
        scene_name = scene.name
        crud.delete_scene(db, scene)
        return build_redirect("/admin/scenes", f"场景“{scene_name}”已删除。")

    return build_redirect("/admin/scenes", "场景不存在。")

