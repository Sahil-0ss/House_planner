"""Architectural validation rules for generated floor plans."""

from __future__ import annotations

from collections import deque

from app.core.config import (
    AREA_TOLERANCE,
    BOUNDARY_TOLERANCE,
    EPSILON,
    MAX_ASPECT_RATIO,
    MIN_SHORT_SIDE,
    PASSAGE_WIDTH_MAX,
    PASSAGE_WIDTH_MIN,
)
from app.models.schemas import PlanSchema


def validate_plan(plan: PlanSchema, min_size_scale: float = 1.0) -> list[str]:
    """Validate geometric integrity, room dimensions, connectivity, and opening rules.

    Returns a list of human-readable error strings; an empty list means the plan is valid.
    """
    errors: list[str] = []
    buildable_w = plan.buildable.width
    buildable_d = plan.buildable.depth
    total_area = buildable_w * buildable_d
    covered_area = 0.0

    if not (PASSAGE_WIDTH_MIN - EPSILON <= plan.passage_width <= PASSAGE_WIDTH_MAX + EPSILON):
        errors.append(
            f"Passage width {plan.passage_width} ft must be between "
            f"{PASSAGE_WIDTH_MIN} and {PASSAGE_WIDTH_MAX} ft."
        )

    rooms = plan.rooms
    for idx, room in enumerate(rooms):
        if room.w <= 0 or room.h <= 0:
            errors.append(f"{room.name} has non-positive dimensions.")
            continue

        covered_area += room.w * room.h

        if (
            room.x < -EPSILON
            or room.y < -EPSILON
            or room.x + room.w > buildable_w + EPSILON
            or room.y + room.h > buildable_d + EPSILON
        ):
            errors.append(f"{room.name} extends beyond the buildable area.")

        short_side = min(room.w, room.h)
        long_side = max(room.w, room.h)
        aspect = long_side / short_side

        base_min = MIN_SHORT_SIDE.get(room.type)
        if base_min is not None:
            min_allowed = base_min * min_size_scale
            if short_side < min_allowed - BOUNDARY_TOLERANCE:
                errors.append(
                    f"{room.name} short side {short_side:.2f} ft is below {min_allowed:.2f} ft."
                )

        max_aspect = MAX_ASPECT_RATIO.get(room.type)
        if max_aspect is not None and aspect > max_aspect + BOUNDARY_TOLERANCE:
            errors.append(
                f"{room.name} aspect ratio {aspect:.2f} exceeds maximum {max_aspect:.2f}."
            )

        for other in rooms[idx + 1 :]:
            overlap_w = min(room.x + room.w, other.x + other.w) - max(room.x, other.x)
            overlap_h = min(room.y + room.h, other.y + other.h) - max(room.y, other.y)
            if overlap_w > BOUNDARY_TOLERANCE and overlap_h > BOUNDARY_TOLERANCE:
                errors.append(f"{room.name} overlaps {other.name}.")

    if abs(covered_area - total_area) > AREA_TOLERANCE:
        errors.append(
            f"Rooms cover {covered_area:.2f} sq ft instead of full buildable area {total_area:.2f} sq ft."
        )

    # Check attached bathroom rule: every bedroom must have an attached bathroom
    bedrooms = [room for room in rooms if room.type == "bedroom"]
    for bedroom in bedrooms:
        if not any(
            room.type == "bathroom" and room.parent == bedroom.id for room in rooms
        ):
            errors.append(f"{bedroom.name} does not have an attached bathroom.")

    # Connectivity graph check (room-to-room adjacency via doors)
    adjacency: dict[str, set[str]] = {room.id: set() for room in rooms}
    for door in plan.doors:
        if door.room_a in adjacency and door.room_b in adjacency:
            adjacency[door.room_a].add(door.room_b)
            adjacency[door.room_b].add(door.room_a)

    for room in rooms:
        if not adjacency[room.id]:
            errors.append(f"{room.name} has no door to an adjacent room.")

    hall = next((room for room in rooms if room.id == "hall-1"), None)
    if hall is None:
        errors.append("A main hall is required.")
    else:
        reached = {hall.id}
        queue: deque[str] = deque([hall.id])
        while queue:
            current = queue.popleft()
            for neighbor in adjacency[current]:
                if neighbor not in reached:
                    reached.add(neighbor)
                    queue.append(neighbor)
        for room in rooms:
            if room.id not in reached:
                errors.append(f"{room.name} is not reachable from the hall.")

    # Validate entry and exterior window placement
    if plan.entry.side != "front":
        errors.append("Main entry must be on the front side.")

    for window in plan.windows:
        if window.room_id == plan.entry.room:
            seg = window.wall_segment
            if (
                plan.entry.side == "front"
                and seg.orientation == "horizontal"
                and abs(seg.y1) < BOUNDARY_TOLERANCE
            ):
                errors.append("Window placed on the wall holding the main entry.")

    return errors
