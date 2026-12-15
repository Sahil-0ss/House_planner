"""SQLAlchemy ORM models and SQLite session management."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.config import DATABASE_URL


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


class PlanRecord(Base):
    """Persisted floor plan JSON indexed by plan ID."""

    __tablename__ = "plans"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    seed: Mapped[int] = mapped_column(Integer, nullable=False)
    plot_json: Mapped[str] = mapped_column(Text, nullable=False)
    counts_json: Mapped[str] = mapped_column(Text, nullable=False)
    plan_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)


class ProjectRecord(Base):
    """Persisted project selections across wizard steps."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    plot_json: Mapped[str] = mapped_column(Text, nullable=False)
    floor_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    floors_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    counts_json: Mapped[str] = mapped_column(Text, nullable=False)
    generated_plan_ids_json: Mapped[str] = mapped_column(Text, nullable=False)
    selected_plan_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=_utc_now,
        onupdate=_utc_now,
    )


def create_db_engine(database_url: str = DATABASE_URL):
    """Create a SQLAlchemy engine configured for SQLite when applicable."""
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args, future=True)


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def init_db(target_engine=engine) -> None:
    """Create all database tables if they do not exist."""
    Base.metadata.create_all(bind=target_engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
