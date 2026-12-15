"""FastAPI application entry point for House Planner backend."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.plans import floors_router, router as plans_router
from app.api.plot import router as plot_router
from app.api.projects import router as projects_router
from app.core.config import CORS_ORIGINS
from app.models.db import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables on application startup."""
    init_db()
    yield


app = FastAPI(
    title="House Planner API",
    description="Backend API for plot boundary calculation, floor plan generation, and project persistence.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(plot_router)
app.include_router(floors_router)
app.include_router(plans_router)
app.include_router(projects_router)


@app.get("/api/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Simple health check endpoint."""
    return {"status": "ok"}
