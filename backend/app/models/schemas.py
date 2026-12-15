"""Pydantic v2 request and response schemas for the House Planner API."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.core.config import (
    DEFAULT_SETBACK_BACK,
    DEFAULT_SETBACK_FRONT,
    DEFAULT_SETBACK_LEFT,
    DEFAULT_SETBACK_RIGHT,
    MIN_BUILDABLE_DEPTH,
    MIN_BUILDABLE_WIDTH,
    PLAN_COUNT_MAX,
    PLAN_COUNT_MIN,
    PLOT_DEPTH_MAX,
    PLOT_DEPTH_MIN,
    PLOT_WIDTH_MAX,
    PLOT_WIDTH_MIN,
)

RoomType = Literal[
    "bedroom",
    "bathroom",
    "hall",
    "kitchen",
    "balcony",
    "stairs",
    "study",
    "passage",
]
ZoneType = Literal["public", "private", "circulation"]
WallOrientation = Literal["horizontal", "vertical"]
EntrySide = Literal["front", "left", "right", "back"]
SwingSide = Literal["left", "right"]


class PlotPreset(BaseModel):
    """A predefined standard plot dimension option."""

    width: float
    depth: float
    area: float
    label: str
    note: str


class PlotPresetsResponse(BaseModel):
    """Response payload for available plot presets."""

    presets: list[PlotPreset]


class SetbacksSchema(BaseModel):
    """Boundary setbacks in feet on all four sides of the plot."""

    front: float = Field(default=DEFAULT_SETBACK_FRONT, ge=0.0)
    back: float = Field(default=DEFAULT_SETBACK_BACK, ge=0.0)
    left: float = Field(default=DEFAULT_SETBACK_LEFT, ge=0.0)
    right: float = Field(default=DEFAULT_SETBACK_RIGHT, ge=0.0)


class RectangleSchema(BaseModel):
    """Axis-aligned rectangle in feet."""

    x: float
    y: float
    width: float
    depth: float


class PlotBoundaryRequest(BaseModel):
    """Input payload for calculating plot boundaries and buildable area."""

    width: float = Field(..., ge=PLOT_WIDTH_MIN, le=PLOT_WIDTH_MAX)
    depth: float = Field(..., ge=PLOT_DEPTH_MIN, le=PLOT_DEPTH_MAX)
    setbacks: SetbacksSchema = Field(default_factory=SetbacksSchema)

    @model_validator(mode="after")
    def validate_usable_buildable_area(self) -> PlotBoundaryRequest:
        """Ensure setbacks leave a usable buildable rectangle."""
        buildable_width = self.width - self.setbacks.left - self.setbacks.right
        buildable_depth = self.depth - self.setbacks.front - self.setbacks.back
        if buildable_width < MIN_BUILDABLE_WIDTH or buildable_depth < MIN_BUILDABLE_DEPTH:
            raise ValueError(
                f"Setbacks leave a {buildable_width:.1f} x {buildable_depth:.1f} ft buildable area, "
                f"which is below the usable minimum of {MIN_BUILDABLE_WIDTH:.0f} x {MIN_BUILDABLE_DEPTH:.0f} ft."
            )
        return self


class PlotBoundaryResponse(BaseModel):
    """Output payload describing plot rectangle, buildable area, and coverage."""

    plot: RectangleSchema
    setbacks: SetbacksSchema
    buildable: RectangleSchema
    plot_area: float
    buildable_area: float
    coverage_percentage: float


class PlotInputSchema(PlotBoundaryRequest):
    """Plot dimensions and setbacks used for plan generation and projects."""


class RoomCountsSchema(BaseModel):
    """Requested room counts for one floor.

    Minimums are relaxed to 0 because upper floors may omit bedrooms,
    bathrooms, and kitchens entirely.
    """

    bedrooms: int = Field(..., ge=0, le=6)
    bathrooms: int = Field(..., ge=0, le=6)
    hall: int = Field(..., ge=0, le=2)
    kitchen: int = Field(..., ge=0, le=2)
    balcony: int = Field(..., ge=0, le=3)
    stairs: int = Field(..., ge=0, le=1)
    study: int = Field(..., ge=0, le=2)


class PlanGenerateRequest(BaseModel):
    """Request body for POST /api/plans/generate."""

    plot: PlotInputSchema
    floor_count: int = Field(default=1, ge=1, le=4)
    floors: list[RoomCountsSchema] = Field(default_factory=list)
    counts: RoomCountsSchema | None = None
    plan_count: int = Field(default=PLAN_COUNT_MIN, ge=PLAN_COUNT_MIN, le=PLAN_COUNT_MAX)
    seed: int | None = Field(default=None, ge=0, le=2_147_483_647)


class RoomSchema(BaseModel):
    """A placed room inside the buildable area (coordinates in feet)."""

    id: str
    type: RoomType
    name: str
    code: str
    zone: ZoneType
    x: float
    y: float
    w: float
    h: float
    parent: str | None = None


class WallSegmentSchema(BaseModel):
    """A line segment on a room wall in buildable-area coordinates (feet)."""

    x1: float
    y1: float
    x2: float
    y2: float
    orientation: WallOrientation


class DoorSchema(BaseModel):
    """A door connecting two rooms (or outside to entry room)."""

    id: str
    room_a: str
    room_b: str
    wall_segment: WallSegmentSchema
    width: float
    swing_side: SwingSide
    swing: Literal[1, -1]
    is_entry: bool = False


class WindowSchema(BaseModel):
    """An exterior window opening on a room wall."""

    id: str
    room_id: str
    wall_segment: WallSegmentSchema
    length: float


class EntrySchema(BaseModel):
    """Main entry point of the floor plan."""

    room: str
    side: EntrySide
    x: float
    y: float
    width: float


class PlanSchema(BaseModel):
    """One generated floor layout (used internally per floor and for validation)."""

    id: str
    seed: int
    plot: RectangleSchema
    setbacks: SetbacksSchema
    buildable: RectangleSchema
    counts: RoomCountsSchema
    zoning: Literal["horizontal", "vertical"]
    mirrored: bool
    passage_width: float
    scale_factor: float
    rooms: list[RoomSchema]
    doors: list[DoorSchema]
    windows: list[WindowSchema]
    entry: EntrySchema


class StairCoreSchema(BaseModel):
    """Shared stair core rectangle in buildable-area coordinates (feet)."""

    x: float
    y: float
    w: float
    h: float


class FloorLevelSchema(BaseModel):
    """One level of a multi-floor plan."""

    floor_index: int
    name: str
    height_ft: float
    built_up_area: float
    counts: RoomCountsSchema
    zoning: Literal["horizontal", "vertical"]
    mirrored: bool
    passage_width: float
    scale_factor: float
    rooms: list[RoomSchema]
    doors: list[DoorSchema]
    windows: list[WindowSchema]
    entry: EntrySchema | None = None


class MultiFloorPlanSchema(BaseModel):
    """Complete generated multi-floor plan payload."""

    id: str
    seed: int
    floor_count: int
    badge: str
    plot: RectangleSchema
    setbacks: SetbacksSchema
    buildable: RectangleSchema
    stair_core: StairCoreSchema | None = None
    total_built_up_area: float
    plumbing_alignment_score: int
    warnings: list[str] = Field(default_factory=list)
    floors: list[FloorLevelSchema]


class PlanGenerateResponse(BaseModel):
    """Response payload for POST /api/plans/generate."""

    plans: list[MultiFloorPlanSchema]
    message: str
    warnings: list[str] = Field(default_factory=list)
    seed: int
    requested_count: int
    generated_count: int


class ProjectCreateRequest(BaseModel):
    """Request body for creating or updating a saved project."""

    id: str | None = None
    name: str = Field(default="My First Home", min_length=1, max_length=120)
    plot: PlotInputSchema
    floor_count: int = Field(default=1, ge=1, le=4)
    floors: list[RoomCountsSchema] = Field(default_factory=list)
    counts: RoomCountsSchema
    generated_plan_ids: list[str] = Field(default_factory=list)
    selected_plan_id: str | None = None


class ProjectResponse(BaseModel):
    """Response payload for a saved project."""

    id: str
    name: str
    plot: PlotInputSchema
    floor_count: int
    floors: list[RoomCountsSchema]
    counts: RoomCountsSchema
    generated_plan_ids: list[str]
    selected_plan_id: str | None
    created_at: datetime
    updated_at: datetime
