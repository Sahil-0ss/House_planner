"""Plot presets and boundary calculation endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.core.config import PLOT_PRESETS
from app.engine.layout import calculate_boundary
from app.models.schemas import (
    PlotBoundaryRequest,
    PlotBoundaryResponse,
    PlotPreset,
    PlotPresetsResponse,
)

router = APIRouter(prefix="/api/plot", tags=["plot"])


@router.get("/presets", response_model=PlotPresetsResponse)
def get_plot_presets() -> PlotPresetsResponse:
    """Return predefined plot dimension options in feet and square feet."""
    presets = [
        PlotPreset(
            width=width,
            depth=depth,
            area=round(width * depth, 2),
            label=f"{int(width)} × {int(depth)} ft",
            note=note,
        )
        for width, depth, note in PLOT_PRESETS
    ]
    return PlotPresetsResponse(presets=presets)


@router.post("/boundary", response_model=PlotBoundaryResponse)
def compute_plot_boundary(payload: PlotBoundaryRequest) -> PlotBoundaryResponse:
    """Validate plot dimensions and setbacks and compute buildable area stats."""
    return calculate_boundary(payload.width, payload.depth, payload.setbacks)
