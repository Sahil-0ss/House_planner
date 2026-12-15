"""Door, entry, and exterior window placement utilities."""

from __future__ import annotations

from app.core.config import (
    BOUNDARY_TOLERANCE,
    EPSILON,
    MAX_ENTRY_DOOR_WIDTH,
    MAX_INTERIOR_DOOR_WIDTH,
    MIN_DOOR_OVERLAP,
    MIN_WINDOW_WALL_SPAN,
    WINDOW_LENGTH_BALCONY,
    WINDOW_LENGTH_BATHROOM,
    WINDOW_LENGTH_DEFAULT,
)
from app.engine.rng import SeededRNG
from app.models.schemas import (
    DoorSchema,
    EntrySchema,
    EntrySide,
    RoomCountsSchema,
    RoomSchema,
    WallOrientation,
    WallSegmentSchema,
    WindowSchema,
)


def _round3(value: float) -> float:
    return round(value, 3)


def make_wall_segment(
    cx: float,
    cy: float,
    length: float,
    orientation: WallOrientation,
) -> WallSegmentSchema:
    """Create a wall segment centered at (cx, cy) with the given length and orientation."""
    half = length / 2.0
    if orientation == "horizontal":
        return WallSegmentSchema(
            x1=_round3(cx - half),
            y1=_round3(cy),
            x2=_round3(cx + half),
            y2=_round3(cy),
            orientation="horizontal",
        )
    return WallSegmentSchema(
        x1=_round3(cx),
        y1=_round3(cy - half),
        x2=_round3(cx),
        y2=_round3(cy + half),
        orientation="vertical",
    )


def create_shared_door(
    door_id: str,
    room_a: RoomSchema,
    room_b: RoomSchema,
    rng: SeededRNG,
) -> DoorSchema | None:
    """Create a door on a shared wall between room_a and room_b, if overlap exceeds minimum."""
    vertical_candidates = (
        (room_a.x + room_a.w, room_b.x),
        (room_b.x + room_b.w, room_a.x),
    )
    for boundary, other in vertical_candidates:
        if abs(boundary - other) < BOUNDARY_TOLERANCE:
            start = max(room_a.y, room_b.y)
            end = min(room_a.y + room_a.h, room_b.y + room_b.h)
            overlap = end - start
            if overlap > MIN_DOOR_OVERLAP:
                width = _round3(min(MAX_INTERIOR_DOOR_WIDTH, overlap * 0.42))
                cx = _round3(boundary)
                cy = _round3(start + overlap / 2.0)
                swing: int = 1 if rng.random() > 0.5 else -1
                return DoorSchema(
                    id=door_id,
                    room_a=room_a.id,
                    room_b=room_b.id,
                    wall_segment=make_wall_segment(cx, cy, width, "vertical"),
                    width=width,
                    swing_side="right" if swing == 1 else "left",
                    swing=1 if swing == 1 else -1,
                    is_entry=False,
                )

    horizontal_candidates = (
        (room_a.y + room_a.h, room_b.y),
        (room_b.y + room_b.h, room_a.y),
    )
    for boundary, other in horizontal_candidates:
        if abs(boundary - other) < BOUNDARY_TOLERANCE:
            start = max(room_a.x, room_b.x)
            end = min(room_a.x + room_a.w, room_b.x + room_b.w)
            overlap = end - start
            if overlap > MIN_DOOR_OVERLAP:
                width = _round3(min(MAX_INTERIOR_DOOR_WIDTH, overlap * 0.42))
                cx = _round3(start + overlap / 2.0)
                cy = _round3(boundary)
                swing = 1 if rng.random() > 0.5 else -1
                return DoorSchema(
                    id=door_id,
                    room_a=room_a.id,
                    room_b=room_b.id,
                    wall_segment=make_wall_segment(cx, cy, width, "horizontal"),
                    width=width,
                    swing_side="right" if swing == 1 else "left",
                    swing=1 if swing == 1 else -1,
                    is_entry=False,
                )

    return None


def _add_shared_door(
    doors: list[DoorSchema],
    room_a: RoomSchema,
    room_b: RoomSchema,
    rng: SeededRNG,
) -> bool:
    door = create_shared_door(f"door-{len(doors) + 1}", room_a, room_b, rng)
    if door is not None:
        doors.append(door)
        return True
    return False


def connect_rooms_and_entry(
    rooms: list[RoomSchema],
    counts: RoomCountsSchema,
    private_layout: str,
    balcony_depth: float,
    passage_y: float,
    rng: SeededRNG,
) -> tuple[list[DoorSchema], EntrySchema]:
    """Place interior doors connecting all zones and the front main entry door."""
    doors: list[DoorSchema] = []
    by_id = {room.id: room for room in rooms}
    hall = by_id["hall-1"]
    passage = by_id["passage-1"]

    # Connect hall-1 to all adjacent public non-balcony rooms
    for room in rooms:
        if room.id != hall.id and room.zone == "public" and room.type != "balcony":
            _add_shared_door(doors, hall, room, rng)

    # Connect public zone to passage (prefer direct hall->passage door; fallback to rooms on passage_y)
    if not _add_shared_door(doors, hall, passage, rng):
        for room in rooms:
            if (
                room.zone == "public"
                and room.type != "balcony"
                and abs(room.y + room.h - passage_y) < BOUNDARY_TOLERANCE
            ):
                _add_shared_door(doors, room, passage, rng)

    # Connect bedrooms to passage (or sequentially in rows mode) and to attached bathrooms
    for index in range(counts.bedrooms):
        bedroom = by_id[f"bedroom-{index + 1}"]
        bathroom = by_id[f"bathroom-{index + 1}"]
        if private_layout == "columns" or index == 0:
            _add_shared_door(doors, bedroom, passage, rng)
        else:
            prev_bedroom = by_id[f"bedroom-{index}"]
            _add_shared_door(doors, bedroom, prev_bedroom, rng)
        _add_shared_door(doors, bedroom, bathroom, rng)

    # Connect each balcony to the adjacent public room behind it (preferring hall-1)
    public_non_balcony = [
        room for room in rooms if room.zone == "public" and room.type != "balcony"
    ]
    for index in range(counts.balcony):
        balcony = by_id[f"balcony-{index + 1}"]
        candidates: list[tuple[int, float, RoomSchema]] = []
        for room in public_non_balcony:
            if abs(room.y - balcony_depth) < BOUNDARY_TOLERANCE:
                overlap = min(room.x + room.w, balcony.x + balcony.w) - max(room.x, balcony.x)
                if overlap > MIN_DOOR_OVERLAP:
                    priority = 0 if room.id == hall.id else 1
                    candidates.append((priority, -overlap, room))
        if candidates:
            candidates.sort(key=lambda item: (item[0], item[1], item[2].id))
            _add_shared_door(doors, balcony, candidates[0][2], rng)

    # Main entry on the front exterior wall into balcony-1 (if present) or hall-1
    entry_target = by_id["balcony-1"] if counts.balcony > 0 else hall
    entry_width = _round3(min(MAX_ENTRY_DOOR_WIDTH, entry_target.w * 0.35))
    entry_x = _round3(entry_target.x + entry_target.w / 2.0)
    entry_y = 0.0

    doors.append(
        DoorSchema(
            id="main-entry",
            room_a="outside",
            room_b=entry_target.id,
            wall_segment=make_wall_segment(entry_x, entry_y, entry_width, "horizontal"),
            width=entry_width,
            swing_side="right",
            swing=1,
            is_entry=True,
        )
    )
    entry = EntrySchema(
        room=entry_target.id,
        side="front",
        x=entry_x,
        y=entry_y,
        width=entry_width,
    )
    return doors, entry


def add_windows(
    rooms: list[RoomSchema],
    buildable_width: float,
    buildable_depth: float,
    doors: list[DoorSchema],
    entry: EntrySchema,
) -> list[WindowSchema]:
    """Place windows on exterior walls, avoiding the main entry wall and all door openings."""
    windows: list[WindowSchema] = []

    for room in rooms:
        if room.type == "bathroom":
            target_length = WINDOW_LENGTH_BATHROOM
        elif room.type == "balcony":
            target_length = WINDOW_LENGTH_BALCONY
        else:
            target_length = WINDOW_LENGTH_DEFAULT

        candidates: list[tuple[EntrySide, bool, float, float, WallOrientation, float]] = [
            (
                "left",
                abs(room.x) < EPSILON,
                0.0,
                room.y + room.h / 2.0,
                "vertical",
                room.h,
            ),
            (
                "right",
                abs(room.x + room.w - buildable_width) < EPSILON,
                buildable_width,
                room.y + room.h / 2.0,
                "vertical",
                room.h,
            ),
            (
                "front",
                abs(room.y) < EPSILON,
                room.x + room.w / 2.0,
                0.0,
                "horizontal",
                room.w,
            ),
            (
                "back",
                abs(room.y + room.h - buildable_depth) < EPSILON,
                room.x + room.w / 2.0,
                buildable_depth,
                "horizontal",
                room.w,
            ),
        ]

        for side, is_outside, cx, cy, orientation, span in candidates:
            if not is_outside or span < MIN_WINDOW_WALL_SPAN:
                continue

            # Rule: No window on the wall that holds the main entry
            if room.id == entry.room and side == entry.side:
                continue

            opening_length = _round3(min(target_length, span * 0.55))
            fixed = cy if orientation == "horizontal" else cx
            center = cx if orientation == "horizontal" else cy

            collides_with_door = False
            for door in doors:
                seg = door.wall_segment
                if seg.orientation != orientation:
                    continue
                door_fixed = seg.y1 if orientation == "horizontal" else seg.x1
                door_center = (
                    (seg.x1 + seg.x2) / 2.0 if orientation == "horizontal" else (seg.y1 + seg.y2) / 2.0
                )
                if (
                    abs(door_fixed - fixed) < BOUNDARY_TOLERANCE
                    and abs(door_center - center) < (door.width + opening_length) / 2.0
                ):
                    collides_with_door = True
                    break

            if collides_with_door:
                continue

            windows.append(
                WindowSchema(
                    id=f"window-{len(windows) + 1}",
                    room_id=room.id,
                    wall_segment=make_wall_segment(_round3(cx), _round3(cy), opening_length, orientation),
                    length=opening_length,
                )
            )

    return windows
