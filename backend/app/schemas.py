from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from .models import AssetType, ImportanceLevel


class AssetBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    type: AssetType
    file_path: str = Field(..., min_length=1, max_length=500)
    description: str = Field(default="", max_length=2000)
    importance_level: ImportanceLevel = ImportanceLevel.MEDIUM
    original_filename: str = Field(default="", max_length=255)
    content_type: str = Field(default="", max_length=120)
    file_size: int = Field(default=0, ge=0)
    enabled: bool = True
    visible_by_default: bool = True
    manual_west: float | None = Field(default=None, ge=-180, le=180)
    manual_south: float | None = Field(default=None, ge=-90, le=90)
    manual_east: float | None = Field(default=None, ge=-180, le=180)
    manual_north: float | None = Field(default=None, ge=-90, le=90)


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    type: AssetType | None = None
    file_path: str | None = Field(default=None, min_length=1, max_length=500)
    description: str | None = Field(default=None, max_length=2000)
    importance_level: ImportanceLevel | None = None
    original_filename: str | None = Field(default=None, max_length=255)
    content_type: str | None = Field(default=None, max_length=120)
    file_size: int | None = Field(default=None, ge=0)
    enabled: bool | None = None
    visible_by_default: bool | None = None
    manual_west: float | None = Field(default=None, ge=-180, le=180)
    manual_south: float | None = Field(default=None, ge=-90, le=90)
    manual_east: float | None = Field(default=None, ge=-180, le=180)
    manual_north: float | None = Field(default=None, ge=-90, le=90)


class AssetRead(AssetBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    scene_ids: list[int] = Field(default_factory=list)
    scene_names: list[str] = Field(default_factory=list)
    scene_count: int = 0
    created_at: datetime
    updated_at: datetime


class AssetDetailRead(AssetRead):
    file_exists: bool
    is_uploaded_file: bool
    absolute_path: str | None = None


class AssetBulkStateUpdate(BaseModel):
    asset_ids: list[int] = Field(default_factory=list)
    enabled: bool


class AssetDeleteResult(BaseModel):
    asset_id: int
    deleted: bool
    delete_file: bool
    file_deleted: bool
    file_path: str


class SceneBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    is_default: bool = False
    asset_ids: list[int] = Field(default_factory=list)


class SceneCreate(SceneBase):
    pass


class SceneUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    is_default: bool | None = None
    asset_ids: list[int] | None = None


class SceneRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    is_default: bool
    asset_ids: list[int] = Field(default_factory=list)
    asset_count: int = 0
    created_at: datetime
    updated_at: datetime


class UploadResponse(BaseModel):
    file_path: str
    filename: str
    content_type: str | None = None
    size: int
