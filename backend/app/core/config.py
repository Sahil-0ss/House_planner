"""Application constants, limits, and configuration settings."""

from __future__ import annotations

import os
from typing import Final

# Plot presets: (width_ft, depth_ft, description)
PLOT_PRESETS: Final[tuple[tuple[float, float, str], ...]] = (
    (20.0, 30.0, "Compact beginnings"),
    (20.0, 40.0, "A deeper footprint"),
    (25.0, 40.0, "Cozy & considered"),
    (30.0, 40.0, "Room to grow"),
    (30.0, 50.0, "Flexible family space"),
    (40.0, 60.0, "Space to dream"),
)

# Plot dimension bounds (feet)
PLOT_WIDTH_MIN: Final[float] = 20.0
PLOT_WIDTH_MAX: Final[float] = 80.0
PLOT_DEPTH_MIN: Final[float] = 25.0
PLOT_DEPTH_MAX: Final[float] = 100.0

# Default setbacks (feet)
DEFAULT_SETBACK_FRONT: Final[float] = 5.0
DEFAULT_SETBACK_BACK: Final[float] = 3.0
DEFAULT_SETBACK_LEFT: Final[float] = 3.0
DEFAULT_SETBACK_RIGHT: Final[float] = 3.0

# Minimum usable buildable area (feet)
MIN_BUILDABLE_WIDTH: Final[float] = 10.0
MIN_BUILDABLE_DEPTH: Final[float] = 18.0

# Room count limits: (min, max, label)
ROOM_LIMITS: Final[dict[str, tuple[int, int, str]]] = {
    "bedrooms": (1, 6, "Bedrooms"),
    "bathrooms": (1, 6, "Bathrooms"),
    "hall": (0, 2, "Hall"),
    "kitchen": (1, 2, "Kitchen"),
    "balcony": (0, 3, "Balcony"),
    "stairs": (0, 1, "Stairs"),
    "study": (0, 2, "Study room"),
}

# Plan generation bounds
PLAN_COUNT_MIN: Final[int] = 10
PLAN_COUNT_MAX: Final[int] = 30
DEFAULT_SEED: Final[int] = 2026

# Minimum short side in feet per room type (at 100% scale)
MIN_SHORT_SIDE: Final[dict[str, float]] = {
    "bedroom": 8.0,
    "bathroom": 4.0,
    "hall": 9.0,
    "kitchen": 7.0,
    "balcony": 3.5,
    "stairs": 4.0,
    "study": 6.5,
}

# Maximum aspect ratio (long side / short side) per room type
MAX_ASPECT_RATIO: Final[dict[str, float]] = {
    "bedroom": 2.8,
    "bathroom": 3.4,
    "hall": 2.8,
    "kitchen": 2.8,
    "balcony": 9.0,
    "stairs": 2.8,
    "study": 2.8,
}

# Circulation and openings constants (feet)
PASSAGE_WIDTH_MIN: Final[float] = 3.0
PASSAGE_WIDTH_MAX: Final[float] = 4.0
MIN_DOOR_OVERLAP: Final[float] = 1.5
MAX_INTERIOR_DOOR_WIDTH: Final[float] = 3.0
MAX_ENTRY_DOOR_WIDTH: Final[float] = 3.5

WINDOW_LENGTH_DEFAULT: Final[float] = 3.0
WINDOW_LENGTH_BATHROOM: Final[float] = 1.5
WINDOW_LENGTH_BALCONY: Final[float] = 4.0
MIN_WINDOW_WALL_SPAN: Final[float] = 2.0

# Progressive size relaxation scales when fewer than requested plans fit
RELAXATION_SCALES: Final[tuple[float, ...]] = (1.0, 0.88, 0.76, 0.65)
MAX_ATTEMPTS_PER_SCALE: Final[int] = 1200

# Multi-floor support
FLOOR_COUNT_MIN: Final[int] = 1
FLOOR_COUNT_MAX: Final[int] = 4
FLOOR_HEIGHT_FT: Final[float] = 9.5
STAIR_CORE_MIN_W: Final[float] = 5.0
STAIR_CORE_MIN_H: Final[float] = 9.0
FLOOR_BADGES: Final[tuple[str, ...]] = ("Ground", "G+1", "G+2", "G+3")
FLOOR_NAMES: Final[tuple[str, ...]] = ("Ground", "First", "Second", "Third")

# Geometric tolerances
EPSILON: Final[float] = 1e-4
BOUNDARY_TOLERANCE: Final[float] = 2e-3
AREA_TOLERANCE: Final[float] = 2e-2

# Database and CORS settings
DATABASE_URL: Final[str] = os.getenv("DATABASE_URL", "sqlite:///./house_planner.db")
CORS_ORIGINS: Final[list[str]] = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:8080,http://127.0.0.1:8080,"
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]
