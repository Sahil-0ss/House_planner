"""Project persistence endpoints (SQLite-backed)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.models.db import ProjectRecord, get_db
from app.models.schemas import (
    PlotInputSchema,
    ProjectCreateRequest,
    ProjectResponse,
    RoomCountsSchema,
)

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _to_project_response(record: ProjectRecord) -> ProjectResponse:
    return ProjectResponse(
        id=record.id,
        name=record.name,
        plot=PlotInputSchema.model_validate_json(record.plot_json),
        counts=RoomCountsSchema.model_validate_json(record.counts_json),
        generated_plan_ids=json.loads(record.generated_plan_ids_json),
        selected_plan_id=record.selected_plan_id,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def save_project(
    payload: ProjectCreateRequest,
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Create or update a saved project with plot, room counts, and plan selections."""
    project_id = payload.id or str(uuid.uuid4())
    existing = db.get(ProjectRecord, project_id)
    now = datetime.now(timezone.utc)

    if existing is None:
        record = ProjectRecord(
            id=project_id,
            name=payload.name,
            plot_json=payload.plot.model_dump_json(),
            counts_json=payload.counts.model_dump_json(),
            generated_plan_ids_json=json.dumps(payload.generated_plan_ids),
            selected_plan_id=payload.selected_plan_id,
            created_at=now,
            updated_at=now,
        )
        db.add(record)
    else:
        existing.name = payload.name
        existing.plot_json = payload.plot.model_dump_json()
        existing.counts_json = payload.counts.model_dump_json()
        existing.generated_plan_ids_json = json.dumps(payload.generated_plan_ids)
        existing.selected_plan_id = payload.selected_plan_id
        existing.updated_at = now
        record = existing

    db.commit()
    db.refresh(record)
    return _to_project_response(record)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(project_id: str, db: Session = Depends(get_db)) -> ProjectResponse:
    """Load a previously saved project by ID."""
    record = db.get(ProjectRecord, project_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' was not found.",
        )
    return _to_project_response(record)
