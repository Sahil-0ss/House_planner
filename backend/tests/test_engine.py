"""Unit tests for the House Planner layout engine and architectural rules."""

from __future__ import annotations

import time
from collections import deque

from app.core.config import BOUNDARY_TOLERANCE, MAX_ASPECT_RATIO, MIN_SHORT_SIDE
from app.engine.layout import calculate_boundary, generate_floor_plans
from app.engine.rules import validate_plan
from app.models.schemas import PlanSchema, PlotInputSchema, RoomCountsSchema, SetbacksSchema


def _default_counts(**overrides: int) -> RoomCountsSchema:
    data = {
        "bedrooms": 2,
        "bathrooms": 2,
        "hall": 1,
        "kitchen": 1,
        "balcony": 1,
        "stairs": 1,
        "study": 0,
    }
    data.update(overrides)
    return RoomCountsSchema(**data)


def _reachable_from_hall(plan: PlanSchema) -> set[str]:
    adjacency: dict[str, set[str]] = {room.id: set() for room in plan.rooms}
    for door in plan.doors:
        if door.room_a in adjacency and door.room_b in adjacency:
            adjacency[door.room_a].add(door.room_b)
            adjacency[door.room_b].add(door.room_a)
    reached = {"hall-1"}
    queue: deque[str] = deque(["hall-1"])
    while queue:
        current = queue.popleft()
        for neighbor in adjacency[current]:
            if neighbor not in reached:
                reached.add(neighbor)
                queue.append(neighbor)
    return reached


def test_no_overlaps_and_full_coverage() -> None:
    """Generated plans must have zero room overlaps and cover the full buildable area."""
    plot = PlotInputSchema(width=40, depth=60)
    response = generate_floor_plans(plot, _default_counts(), plan_count=15, seed=2026)

    assert response.generated_count == 15
    for plan in response.plans:
        assert validate_plan(plan, min_size_scale=plan.scale_factor) == []
        total_room_area = sum(room.w * room.h for room in plan.rooms)
        buildable_area = plan.buildable.width * plan.buildable.depth
        assert abs(total_room_area - buildable_area) <= 0.05

        for idx, room_a in enumerate(plan.rooms):
            for room_b in plan.rooms[idx + 1 :]:
                overlap_w = min(room_a.x + room_a.w, room_b.x + room_b.w) - max(room_a.x, room_b.x)
                overlap_h = min(room_a.y + room_a.h, room_b.y + room_b.h) - max(room_a.y, room_b.y)
                assert not (overlap_w > BOUNDARY_TOLERANCE and overlap_h > BOUNDARY_TOLERANCE)


def test_minimum_sizes_and_aspect_ratios_respected() -> None:
    """Rooms must obey minimum short side (scaled) and maximum aspect ratio constraints."""
    plot = PlotInputSchema(width=40, depth=60)
    counts = _default_counts(bedrooms=3, bathrooms=4, study=1)
    response = generate_floor_plans(plot, counts, plan_count=12, seed=77)

    assert response.generated_count == 12
    for plan in response.plans:
        for room in plan.rooms:
            short_side = min(room.w, room.h)
            aspect = max(room.w, room.h) / short_side
            if room.type in MIN_SHORT_SIDE:
                assert short_side >= MIN_SHORT_SIDE[room.type] * plan.scale_factor - BOUNDARY_TOLERANCE
            if room.type in MAX_ASPECT_RATIO:
                assert aspect <= MAX_ASPECT_RATIO[room.type] + BOUNDARY_TOLERANCE


def test_every_room_reachable_from_hall() -> None:
    """Graph search from hall-1 through doors must reach every room."""
    plot = PlotInputSchema(width=30, depth=50)
    response = generate_floor_plans(plot, _default_counts(), plan_count=10, seed=101)

    assert response.generated_count == 10
    for plan in response.plans:
        reached = _reachable_from_hall(plan)
        assert {room.id for room in plan.rooms} == reached


def test_same_seed_returns_identical_plans() -> None:
    """Calling generation twice with the same seed must return byte-identical plans."""
    plot = PlotInputSchema(width=30, depth=40)
    counts = _default_counts()

    first = generate_floor_plans(plot, counts, plan_count=10, seed=4242)
    second = generate_floor_plans(plot, counts, plan_count=10, seed=4242)

    assert first.generated_count == 10
    assert first.model_dump() == second.model_dump()
    assert len({tuple((r.type, r.x, r.y, r.w, r.h) for r in p.rooms) for p in first.plans}) == 10
    assert {p.zoning for p in first.plans} == {"horizontal", "vertical"}


def test_attached_and_common_bathrooms() -> None:
    """Every bedroom gets an attached bathroom; extra bathrooms go to the public zone."""
    plot = PlotInputSchema(width=40, depth=60)
    counts = _default_counts(bedrooms=2, bathrooms=4)
    response = generate_floor_plans(plot, counts, plan_count=10, seed=55)

    assert response.generated_count == 10
    plan = response.plans[0]
    bedrooms = [room for room in plan.rooms if room.type == "bedroom"]
    assert len(bedrooms) == 2
    for bedroom in bedrooms:
        assert any(
            room.type == "bathroom" and room.parent == bedroom.id
            for room in plan.rooms
        )
    common_baths = [
        room for room in plan.rooms if room.id.startswith("common-bath") and room.zone == "public"
    ]
    assert len(common_baths) == 2


def test_windows_entry_and_door_clearances() -> None:
    """Entry must be on the front, no windows on the entry wall, and bathroom windows shorter."""
    plot = PlotInputSchema(width=30, depth=40)
    response = generate_floor_plans(plot, _default_counts(balcony=0), plan_count=10, seed=99)

    assert response.generated_count == 10
    for plan in response.plans:
        assert plan.entry.side == "front"
        assert plan.entry.room == "hall-1"

        for window in plan.windows:
            seg = window.wall_segment
            # No window on the wall holding main entry
            if window.room_id == plan.entry.room and seg.orientation == "horizontal":
                assert abs(seg.y1) > BOUNDARY_TOLERANCE

            room = next(r for r in plan.rooms if r.id == window.room_id)
            if room.type == "bathroom":
                assert window.length <= 1.5 + BOUNDARY_TOLERANCE

            # No window overlaps a door
            w_fixed = seg.y1 if seg.orientation == "horizontal" else seg.x1
            w_center = (seg.x1 + seg.x2) / 2 if seg.orientation == "horizontal" else (seg.y1 + seg.y2) / 2
            for door in plan.doors:
                d_seg = door.wall_segment
                if d_seg.orientation != seg.orientation:
                    continue
                d_fixed = d_seg.y1 if d_seg.orientation == "horizontal" else d_seg.x1
                d_center = (
                    (d_seg.x1 + d_seg.x2) / 2
                    if d_seg.orientation == "horizontal"
                    else (d_seg.y1 + d_seg.y2) / 2
                )
                overlaps = (
                    abs(d_fixed - w_fixed) < BOUNDARY_TOLERANCE
                    and abs(d_center - w_center) < (door.width + window.length) / 2
                )
                assert not overlaps


def test_progressive_relaxation_and_clear_messages() -> None:
    """Tight plots use relaxed minimum sizes or return partial/empty results with clear messages."""
    # Tight 20x30 plot with 1 bed, 1 bath, 1 hall, 1 kitchen, 1 balcony -> needs relaxation
    tight_plot = PlotInputSchema(width=20, depth=30)
    tight_counts = _default_counts(bedrooms=1, bathrooms=1, balcony=1, stairs=0)
    relaxed_resp = generate_floor_plans(tight_plot, tight_counts, plan_count=10, seed=123)
    assert relaxed_resp.generated_count > 0
    assert any(p.scale_factor < 1.0 for p in relaxed_resp.plans)

    # Impossible room count on small plot
    impossible_counts = _default_counts(bedrooms=6, bathrooms=6, balcony=2, stairs=1, study=2)
    empty_resp = generate_floor_plans(tight_plot, impossible_counts, plan_count=10, seed=123)
    assert empty_resp.generated_count == 0
    assert empty_resp.plans == []
    assert "larger plot" in empty_resp.message.lower()

    # Fewer bathrooms than bedrooms
    bad_bath = _default_counts(bedrooms=3, bathrooms=1)
    bath_resp = generate_floor_plans(PlotInputSchema(width=40, depth=60), bad_bath, plan_count=10)
    assert bath_resp.generated_count == 0
    assert "bathroom" in bath_resp.message.lower()


def test_generation_performance_30_plans_under_2_seconds() -> None:
    """Generating 30 plans for a 30x40 plot must finish in well under 2 seconds."""
    plot = PlotInputSchema(width=30, depth=40)
    counts = _default_counts()

    start = time.perf_counter()
    response = generate_floor_plans(plot, counts, plan_count=30, seed=2026)
    elapsed = time.perf_counter() - start

    assert response.generated_count == 30
    assert elapsed < 2.0, f"Generation took {elapsed:.3f}s (expected < 2.0s)"


def test_boundary_calculation_matches_setbacks() -> None:
    """Buildable area subtracts left+right and front+back setbacks accurately."""
    boundary = calculate_boundary(30, 40, SetbacksSchema(front=5, back=3, left=3, right=3))
    assert boundary.buildable.width == 24
    assert boundary.buildable.depth == 32
    assert boundary.plot_area == 1200
    assert boundary.buildable_area == 768
    assert boundary.coverage_percentage == 64.0
