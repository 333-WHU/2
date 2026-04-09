import enum

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Table, Text, func
from sqlalchemy.orm import relationship

from .db import Base


class AssetType(str, enum.Enum):
    TILES_3D = "3dtiles"
    TERRAIN = "terrain"
    IMAGERY = "imagery"
    MODEL = "model"


class ImportanceLevel(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


scene_assets = Table(
    "scene_assets",
    Base.metadata,
    Column("scene_id", ForeignKey("scenes.id", ondelete="CASCADE"), primary_key=True),
    Column("asset_id", ForeignKey("assets.id", ondelete="CASCADE"), primary_key=True),
)


class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    type = Column(String(50), nullable=False)
    file_path = Column(String(500), nullable=False)
    description = Column(Text, nullable=False, default="")
    importance_level = Column(String(20), nullable=False, default=ImportanceLevel.MEDIUM.value)
    original_filename = Column(String(255), nullable=False, default="")
    content_type = Column(String(120), nullable=False, default="")
    file_size = Column(Integer, nullable=False, default=0)
    enabled = Column(Boolean, nullable=False, default=True)
    visible_by_default = Column(Boolean, nullable=False, default=True)
    manual_west = Column(Float, nullable=True)
    manual_south = Column(Float, nullable=True)
    manual_east = Column(Float, nullable=True)
    manual_north = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    scenes = relationship("Scene", secondary=scene_assets, back_populates="assets")

    @property
    def scene_ids(self) -> list[int]:
        return [scene.id for scene in self.scenes]

    @property
    def scene_names(self) -> list[str]:
        return [scene.name for scene in self.scenes]

    @property
    def scene_count(self) -> int:
        return len(self.scenes)


class Scene(Base):
    __tablename__ = "scenes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    description = Column(Text, nullable=False, default="")
    is_default = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    assets = relationship("Asset", secondary=scene_assets, back_populates="scenes")

    @property
    def asset_ids(self) -> list[int]:
        return [asset.id for asset in self.assets]

    @property
    def asset_count(self) -> int:
        return len(self.assets)
