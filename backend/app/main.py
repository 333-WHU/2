import os

from sqlalchemy import inspect, select, text

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import crud, models, schemas
from .db import Base, SessionLocal, engine
from .routers import admin, assets, scenes, uploads
from .storage import STATIC_DIR, UPLOADS_DIR


app = FastAPI(
    title="WebGPU Geospatial Optimizer Backend",
    description="Phase 4 backend for asset, scene, and upload management.",
    version="0.4.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.include_router(admin.router)
app.include_router(assets.router)
app.include_router(scenes.router)
app.include_router(uploads.router)


def seed_demo_data() -> None:
    with SessionLocal() as db:
        existing_asset = db.scalar(select(models.Asset.id))
        if existing_asset is not None:
            return

        demo_assets = [
            schemas.AssetCreate(
                name="Global Terrain L0",
                type=models.AssetType.TERRAIN,
                file_path="/uploads/demo-terrain.tif",
                description="Global terrain dataset placeholder for pipeline smoke testing.",
                importance_level=models.ImportanceLevel.HIGH,
                enabled=True,
                visible_by_default=True,
            ),
            schemas.AssetCreate(
                name="City Imagery Mosaic",
                type=models.AssetType.IMAGERY,
                file_path="/uploads/demo-imagery.mbtiles",
                description="Imagery mosaic placeholder used by the compare workspace.",
                importance_level=models.ImportanceLevel.MEDIUM,
                enabled=True,
                visible_by_default=True,
            ),
            schemas.AssetCreate(
                name="Campus 3D Tiles",
                type=models.AssetType.TILES_3D,
                file_path="/uploads/demo-campus-tileset.json",
                description="3D tiles placeholder reserved for future Cesium/WebGPU integration.",
                importance_level=models.ImportanceLevel.CRITICAL,
                enabled=True,
                visible_by_default=False,
            ),
        ]

        created_assets = [crud.create_asset(db, asset_in) for asset_in in demo_assets]
        crud.create_scene(
            db,
            schemas.SceneCreate(
                name="Baseline Research Scene",
                description="Default scene binding terrain and imagery assets for the UI shell.",
                is_default=True,
                asset_ids=[created_assets[0].id, created_assets[1].id],
            ),
        )


def run_legacy_migrations() -> None:
    inspector = inspect(engine)
    asset_columns = {column["name"] for column in inspector.get_columns("assets")} if inspector.has_table("assets") else set()
    scene_columns = {column["name"] for column in inspector.get_columns("scenes")} if inspector.has_table("scenes") else set()

    with engine.begin() as connection:
        if inspector.has_table("assets"):
            if "importance_level" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN importance_level VARCHAR(20) NOT NULL DEFAULT 'medium'"))
            if "original_filename" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN original_filename VARCHAR(255) NOT NULL DEFAULT ''"))
            if "content_type" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN content_type VARCHAR(120) NOT NULL DEFAULT ''"))
            if "file_size" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN file_size INTEGER NOT NULL DEFAULT 0"))
            if "manual_west" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN manual_west FLOAT"))
            if "manual_south" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN manual_south FLOAT"))
            if "manual_east" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN manual_east FLOAT"))
            if "manual_north" not in asset_columns:
                connection.execute(text("ALTER TABLE assets ADD COLUMN manual_north FLOAT"))

        if inspector.has_table("scenes") and "is_default" not in scene_columns:
            connection.execute(text("ALTER TABLE scenes ADD COLUMN is_default BOOLEAN NOT NULL DEFAULT 0"))

    with SessionLocal() as db:
        if crud.get_default_scene(db) is None:
            fallback_scene = db.scalar(select(models.Scene).order_by(models.Scene.created_at.asc(), models.Scene.id.asc()))
            if fallback_scene is not None:
                fallback_scene.is_default = True
                db.add(fallback_scene)
                db.commit()


@app.on_event("startup")
def on_startup() -> None:
    Base.metadata.create_all(bind=engine)
    run_legacy_migrations()
    seed_demo_data()


@app.get("/", include_in_schema=False)
def index() -> RedirectResponse:
    admin_url = os.getenv("BACKEND_ADMIN_URL", "/admin/assets")
    return RedirectResponse(url=admin_url, status_code=307)


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok"}
