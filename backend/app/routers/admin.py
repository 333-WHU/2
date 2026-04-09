import os
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.templating import Jinja2Templates
from pydantic import ValidationError
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..db import get_db
from ..imagery import prepare_imagery_delivery_artifacts
from ..models import AssetType, ImportanceLevel
from ..storage import (
    ALLOWED_EXTENSIONS,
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


def parse_optional_bound(value: str, *, label: str, minimum: float, maximum: float) -> float | None:
    normalized = value.strip()
    if not normalized:
        return None
    try:
        parsed = float(normalized)
    except ValueError as exc:
        raise StorageValidationError(f"{label}必须是数字。") from exc
    if parsed < minimum or parsed > maximum:
        raise StorageValidationError(f"{label}必须在 {minimum} 到 {maximum} 之间。")
    return parsed


def resolve_manual_bounds_payload(*, west: str, south: str, east: str, north: str) -> dict[str, float | None]:
    payload = {
        "manual_west": parse_optional_bound(west, label="西边界", minimum=-180.0, maximum=180.0),
        "manual_south": parse_optional_bound(south, label="南边界", minimum=-90.0, maximum=90.0),
        "manual_east": parse_optional_bound(east, label="东边界", minimum=-180.0, maximum=180.0),
        "manual_north": parse_optional_bound(north, label="北边界", minimum=-90.0, maximum=90.0),
    }
    values = list(payload.values())
    if any(value is None for value in values) and any(value is not None for value in values):
        raise StorageValidationError("手动影像范围必须同时填写西、南、东、北四个值，或全部留空。")
    if values[0] is not None:
        if payload["manual_west"] >= payload["manual_east"]:
            raise StorageValidationError("手动影像范围要求西边界小于东边界。")
        if payload["manual_south"] >= payload["manual_north"]:
            raise StorageValidationError("手动影像范围要求南边界小于北边界。")
    return payload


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
            "manual_west": None,
            "manual_south": None,
            "manual_east": None,
            "manual_north": None,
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
        "manual_west": getattr(asset, "manual_west", None),
        "manual_south": getattr(asset, "manual_south", None),
        "manual_east": getattr(asset, "manual_east", None),
        "manual_north": getattr(asset, "manual_north", None),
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
    manual_west: str,
    manual_south: str,
    manual_east: str,
    manual_north: str,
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

    if asset_type == AssetType.MODEL.value:
        suffix = Path(final_file_path).suffix.lower()
        allowed_model_extensions = ALLOWED_EXTENSIONS[AssetType.MODEL.value]
        if suffix not in allowed_model_extensions:
            raise StorageValidationError("当前 Cesium 模型渲染只支持 .glb 和 .gltf；.obj/.fbx 请先转换后再导入。")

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
        **resolve_manual_bounds_payload(
            west=manual_west,
            south=manual_south,
            east=manual_east,
            north=manual_north,
        ),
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
    background_tasks: BackgroundTasks,
    name: str = Form(...),
    type: str = Form(...),
    file_path: str = Form(""),
    description: str = Form(""),
    importance_level: str = Form(ImportanceLevel.MEDIUM.value),
    enabled: str | None = Form(None),
    visible_by_default: str | None = Form(None),
    manual_west: str = Form(""),
    manual_south: str = Form(""),
    manual_east: str = Form(""),
    manual_north: str = Form(""),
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
            manual_west=manual_west,
            manual_south=manual_south,
            manual_east=manual_east,
            manual_north=manual_north,
            upload_file=upload_file,
        )
        asset_in = schemas.AssetCreate(**form_payload)
        created_asset = crud.create_asset(db, asset_in)
        background_tasks.add_task(prepare_imagery_delivery_artifacts, created_asset.file_path)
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
            "manual_west": manual_west.strip() or None,
            "manual_south": manual_south.strip() or None,
            "manual_east": manual_east.strip() or None,
            "manual_north": manual_north.strip() or None,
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
    background_tasks: BackgroundTasks,
    name: str = Form(...),
    type: str = Form(...),
    file_path: str = Form(""),
    description: str = Form(""),
    importance_level: str = Form(ImportanceLevel.MEDIUM.value),
    enabled: str | None = Form(None),
    visible_by_default: str | None = Form(None),
    manual_west: str = Form(""),
    manual_south: str = Form(""),
    manual_east: str = Form(""),
    manual_north: str = Form(""),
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
            manual_west=manual_west,
            manual_south=manual_south,
            manual_east=manual_east,
            manual_north=manual_north,
            upload_file=upload_file,
            existing_asset=asset,
        )
        asset_in = schemas.AssetUpdate(**form_payload)
        updated_asset = crud.update_asset(db, asset, asset_in)
        background_tasks.add_task(prepare_imagery_delivery_artifacts, updated_asset.file_path)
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
            "manual_west": manual_west.strip() or None,
            "manual_south": manual_south.strip() or None,
            "manual_east": manual_east.strip() or None,
            "manual_north": manual_north.strip() or None,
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

