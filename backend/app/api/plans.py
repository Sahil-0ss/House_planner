"""Floor plan generation and retrieval endpoints."""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.engine.layout import generate_floor_plans, get_floor_defaults
from app.models.db import PlanRecord, get_db
from app.models.schemas import (
    FloorDefaultsResponse,
    PlanGenerateRequest,
    PlanGenerateResponse,
    MultiFloorPlanSchema,
)

floors_router = APIRouter(prefix="/api/floors", tags=["floors"])


@floors_router.get("/defaults", response_model=FloorDefaultsResponse)
def get_floor_defaults_endpoint(
    floors: int = 1,
    width: float = 30.0,
    depth: float = 40.0,
) -> FloorDefaultsResponse:
    """Suggest per-floor room count defaults for the requested number of floors."""
    return get_floor_defaults(floors=floors, width=width, depth=depth)


router = APIRouter(prefix="/api/plans", tags=["plans"])


@router.post("/generate", response_model=PlanGenerateResponse)
def generate_plans(
    payload: PlanGenerateRequest,
    db: Session = Depends(get_db),
) -> PlanGenerateResponse:
    """Generate validated multi-floor plans and persist them in SQLite for retrieval."""
    response = generate_floor_plans(
        plot=payload.plot,
        floor_count=payload.floor_count,
        floor_counts=payload.floors if payload.floors else ([payload.counts] if payload.counts else []),
        plan_count=payload.plan_count,
        seed=payload.seed,
    )

    if response.plans:
        for plan in response.plans:
            existing = db.get(PlanRecord, plan.id)
            if existing is None:
                db.add(
                    PlanRecord(
                        id=plan.id,
                        seed=plan.seed,
                        plot_json=payload.plot.model_dump_json(),
                        counts_json=json.dumps([c.model_dump() for c in payload.floors] or ([payload.counts.model_dump()] if payload.counts else [])),
                        plan_json=plan.model_dump_json(),
                    )
                )
            else:
                existing.seed = plan.seed
                existing.plot_json = payload.plot.model_dump_json()
                existing.plan_json = plan.model_dump_json()
    db.commit()

    return response


@router.get("/{plan_id}", response_model=MultiFloorPlanSchema)
def get_plan(plan_id: str, db: Session = Depends(get_db)) -> MultiFloorPlanSchema:
    """Retrieve a previously generated and saved floor plan by ID."""
    record = db.get(PlanRecord, plan_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Plan '{plan_id}' was not found.",
        )
    return MultiFloorPlanSchema.model_validate_json(record.plan_json)
