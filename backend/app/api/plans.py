"""Floor plan generation and retrieval endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.engine.layout import generate_floor_plans
from app.models.db import PlanRecord, get_db
from app.models.schemas import PlanGenerateRequest, PlanGenerateResponse, PlanSchema

router = APIRouter(prefix="/api/plans", tags=["plans"])


@router.post("/generate", response_model=PlanGenerateResponse)
def generate_plans(
    payload: PlanGenerateRequest,
    db: Session = Depends(get_db),
) -> PlanGenerateResponse:
    """Generate validated floor plans and persist them in SQLite for retrieval."""
    response = generate_floor_plans(
        plot=payload.plot,
        counts=payload.counts,
        plan_count=payload.plan_count,
        seed=payload.seed,
    )

    if response.plans:
        plot_json = payload.plot.model_dump_json()
        counts_json = payload.counts.model_dump_json()
        for plan in response.plans:
            plan_json = plan.model_dump_json()
            existing = db.get(PlanRecord, plan.id)
            if existing is None:
                db.add(
                    PlanRecord(
                        id=plan.id,
                        seed=plan.seed,
                        plot_json=plot_json,
                        counts_json=counts_json,
                        plan_json=plan_json,
                    )
                )
            else:
                existing.seed = plan.seed
                existing.plot_json = plot_json
                existing.counts_json = counts_json
                existing.plan_json = plan_json
        db.commit()

    return response


@router.get("/{plan_id}", response_model=PlanSchema)
def get_plan(plan_id: str, db: Session = Depends(get_db)) -> PlanSchema:
    """Retrieve a previously generated and saved floor plan by ID."""
    record = db.get(PlanRecord, plan_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Plan '{plan_id}' was not found.",
        )
    return PlanSchema.model_validate_json(record.plan_json)
