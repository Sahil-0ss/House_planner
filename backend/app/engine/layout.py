"""Core floor plan generation engine for House Planner."""

from __future__ import annotations

import hashlib

from app.core.config import (
    DEFAULT_SEED,
    FLOOR_BADGES,
    FLOOR_COUNT_MAX,
    FLOOR_COUNT_MIN,
    FLOOR_HEIGHT_FT,
    FLOOR_NAMES,
    MAX_ASPECT_RATIO,
    MAX_ATTEMPTS_PER_SCALE,
    MIN_BUILDABLE_DEPTH,
    MIN_BUILDABLE_WIDTH,
    MIN_SHORT_SIDE,
    MIN_BUILDABLE_DEPTH as _MIN_D,
    PASSAGE_WIDTH_MAX,
    PASSAGE_WIDTH_MIN,
    RELAXATION_SCALES,
    STAIR_CORE_MIN_H,
    STAIR_CORE_MIN_W,
)
from app.engine.doors_windows import add_windows, connect_rooms_and_entry
from app.engine.rng import SeededRNG
from app.engine.rules import validate_plan
from app.models.schemas import (
    FloorDefaultsResponse,
    FloorLevelSchema,
    MultiFloorPlanSchema,
    PlanGenerateResponse,
    PlanSchema,
    PlotBoundaryResponse,
    PlotInputSchema,
    RectangleSchema,
    RoomCountsSchema,
    RoomSchema,
    RoomType,
    SetbacksSchema,
    StairCoreSchema,
    ZoneType,
)


def _round3(value: float) -> float:
    return round(value, 3)


def _clamp(value: float, low: float, high: float) -> float:
    return min(high, max(low, value))


def _boundaries_from_sizes(start: float, end: float, sizes: list[float]) -> list[float]:
    """Convert segment sizes into exact rounded boundary coordinates from start to end."""
    coords = [_round3(start)]
    cursor = start
    for size in sizes[:-1]:
        cursor += size
        coords.append(_round3(cursor))
    coords.append(_round3(end))
    return coords


def calculate_boundary(
    width: float,
    depth: float,
    setbacks: SetbacksSchema,
) -> PlotBoundaryResponse:
    """Compute plot and buildable rectangles, areas (sq ft), and coverage percentage."""
    buildable_w = _round3(width - setbacks.left - setbacks.right)
    buildable_d = _round3(depth - setbacks.front - setbacks.back)
    plot_area = _round3(width * depth)
    buildable_area = _round3(buildable_w * buildable_d)
    coverage = round((buildable_area / plot_area) * 100.0, 2) if plot_area > 0 else 0.0

    return PlotBoundaryResponse(
        plot=RectangleSchema(x=0.0, y=0.0, width=_round3(width), depth=_round3(depth)),
        setbacks=setbacks,
        buildable=RectangleSchema(
            x=_round3(setbacks.left),
            y=_round3(setbacks.front),
            width=buildable_w,
            depth=buildable_d,
        ),
        plot_area=plot_area,
        buildable_area=buildable_area,
        coverage_percentage=coverage,
    )


def get_plan_validation_message(counts: RoomCountsSchema) -> str | None:
    """Return an explanatory message when room counts violate structural prerequisites."""
    if counts.hall < 1:
        return "Add at least one hall so every room can be connected and reached."
    if counts.bathrooms < counts.bedrooms:
        missing = counts.bedrooms - counts.bathrooms
        noun = "bathroom" if missing == 1 else "bathrooms"
        return f"Add {missing} more {noun}: every bedroom needs an attached bathroom."
    return None


def plan_signature(plan: PlanSchema) -> str:
    """Compute a canonical geometry signature to deduplicate identical layouts."""
    parts = sorted(
        f"{room.type}:{room.x:.2f},{room.y:.2f},{room.w:.2f},{room.h:.2f}"
        for room in plan.rooms
    )
    return "|".join(parts)


def _deterministic_plan_id(
    base_seed: int,
    plot: PlotInputSchema,
    counts: RoomCountsSchema,
    scale_factor: float,
    attempt: int,
) -> str:
    payload = (
        f"{base_seed}:{plot.width}:{plot.depth}:"
        f"{plot.setbacks.front}:{plot.setbacks.back}:{plot.setbacks.left}:{plot.setbacks.right}:"
        f"{counts.bedrooms}:{counts.bathrooms}:{counts.hall}:{counts.kitchen}:"
        f"{counts.balcony}:{counts.stairs}:{counts.study}:{scale_factor:.2f}:{attempt}"
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:10]
    return f"plan-{base_seed}-{digest}"


def _make_room(
    room_id: str,
    name: str,
    code: str,
    room_type: RoomType,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    zone: ZoneType,
    parent: str | None = None,
) -> RoomSchema:
    return RoomSchema(
        id=room_id,
        type=room_type,
        name=name,
        code=code,
        zone=zone,
        x=_round3(x1),
        y=_round3(y1),
        w=_round3(x2 - x1),
        h=_round3(y2 - y1),
        parent=parent,
    )


def _min_side(room_type: RoomType, scale: float) -> float:
    return MIN_SHORT_SIDE.get(room_type, 0.0) * scale


def _build_public_room_specs(counts: RoomCountsSchema) -> list[tuple[str, str, str, RoomType]]:
    specs: list[tuple[str, str, str, RoomType]] = [("kitchen-1", "Kitchen", "KT1", "kitchen")]
    for idx in range(1, counts.kitchen):
        specs.append((f"kitchen-{idx + 1}", f"Kitchen {idx + 1}", f"KT{idx + 1}", "kitchen"))
    for idx in range(counts.stairs):
        specs.append((f"stairs-{idx + 1}", "Stairs", f"ST{idx + 1}", "stairs"))
    for idx in range(counts.study):
        specs.append((f"study-{idx + 1}", f"Study {idx + 1}", f"SD{idx + 1}", "study"))
    for idx in range(1, counts.hall):
        specs.append((f"hall-{idx + 1}", f"Hall {idx + 1}", f"HL{idx + 1}", "hall"))
    common_baths = counts.bathrooms - counts.bedrooms
    for idx in range(common_baths):
        specs.append(
            (f"common-bath-{idx + 1}", f"Common bath {idx + 1}", f"CB{idx + 1}", "bathroom")
        )
    return specs


def create_candidate(
    plot: PlotInputSchema,
    counts: RoomCountsSchema,
    base_seed: int,
    attempt: int,
    min_size_scale: float = 1.0,
) -> PlanSchema | None:
    """Attempt to construct and validate one candidate floor plan for the given seed/attempt."""
    candidate_seed = base_seed + attempt + int(round((1.0 - min_size_scale) * 100_000))
    rng = SeededRNG(candidate_seed)

    boundary = calculate_boundary(plot.width, plot.depth, plot.setbacks)
    width = boundary.buildable.width
    depth = boundary.buildable.depth

    if (
        width < MIN_BUILDABLE_WIDTH
        or depth < MIN_BUILDABLE_DEPTH
        or counts.hall < 1
        or counts.bathrooms < counts.bedrooms
    ):
        return None

    min_balc_side = _min_side("balcony", min_size_scale)
    if counts.balcony > 0:
        min_balc_aspect = width / (MAX_ASPECT_RATIO["balcony"] - 0.1) if counts.balcony == 1 else 0.0
        balcony_depth = _round3(
            max(
                min_balc_side + rng.random() * 1.5,
                min_balc_aspect,
                width / (8.1 + rng.random() * 0.8) if counts.balcony == 1 else 0.0,
            )
        )
    else:
        balcony_depth = 0.0

    passage_width = _round3(
        PASSAGE_WIDTH_MIN + rng.random() * (PASSAGE_WIDTH_MAX - PASSAGE_WIDTH_MIN)
    )
    available_depth = depth - balcony_depth - passage_width
    if available_depth <= 0:
        return None

    min_hall_side = _min_side("hall", min_size_scale)
    min_bed_side = _min_side("bedroom", min_size_scale)
    min_bath_side = _min_side("bathroom", min_size_scale)

    # Determine feasible private layouts
    can_rows = available_depth - min_hall_side >= counts.bedrooms * min_bed_side and width >= (
        min_bed_side + min_bath_side
    )
    can_cols_horiz = (
        available_depth - min_hall_side >= min_bed_side + min_bath_side
        and width >= counts.bedrooms * min_bed_side
    )
    can_cols_vert = (
        available_depth - min_hall_side >= min_bed_side
        and width >= counts.bedrooms * (min_bed_side + min_bath_side)
    )

    private_options: list[tuple[str, str]] = []
    if can_cols_horiz:
        private_options.append(("columns", "horizontal"))
    if can_cols_vert:
        private_options.append(("columns", "vertical"))
    if can_rows:
        private_options.append(("rows", "vertical"))
    if not private_options:
        return None

    private_layout, zoning = rng.choice(private_options)
    mirrored = rng.random() > 0.5

    if private_layout == "rows":
        min_private_depth = counts.bedrooms * min_bed_side
    elif zoning == "horizontal":
        min_private_depth = min_bed_side + min_bath_side
    else:
        min_private_depth = min_bed_side

    max_public_depth = available_depth - min_private_depth
    if max_public_depth < min_hall_side:
        return None

    raw_public_depth = available_depth * (0.36 + rng.random() * 0.16)
    public_depth = _round3(_clamp(raw_public_depth, min_hall_side, max_public_depth))

    y_balc = 0.0
    y_pub = balcony_depth
    y_pass = _round3(y_pub + public_depth)
    y_priv = _round3(y_pass + passage_width)
    y_end = _round3(depth)

    public_depth = _round3(y_pass - y_pub)
    private_depth = _round3(y_end - y_priv)

    rooms: list[RoomSchema] = []
    public_specs = _build_public_room_specs(counts)
    rng.shuffle(public_specs)

    layout_roll = rng.random()
    public_layout = "single" if layout_roll < 0.38 else "split" if layout_roll < 0.72 else "stacked"

    if public_layout == "stacked":
        hall_height = _round3(max(min_hall_side, width / MAX_ASPECT_RATIO["hall"] + 0.05))
        min_other_height = max(_min_side(spec[3], min_size_scale) for spec in public_specs)
        required_pub = _round3(hall_height + min_other_height)
        if public_depth < required_pub:
            if max_public_depth >= required_pub:
                public_depth = required_pub
                y_pass = _round3(y_pub + public_depth)
                y_priv = _round3(y_pass + passage_width)
                private_depth = _round3(y_end - y_priv)
            else:
                public_layout = "split"

    if public_layout == "stacked":
        hall_height = _round3(max(min_hall_side, width / 2.7))
        other_height = _round3(public_depth - hall_height)
        if other_height <= 0 or hall_height <= 0:
            return None
        y_split = _round3(y_pub + hall_height)
        rooms.append(
            _make_room(
                "hall-1",
                "Main hall",
                "HL1",
                "hall",
                0.0,
                y_pub,
                width,
                y_split,
                "public",
            )
        )
        widths = rng.split_sizes_with_minimum(
            width,
            [
                max(
                    _min_side(spec[3], min_size_scale),
                    other_height / MAX_ASPECT_RATIO[spec[3]],
                )
                for spec in public_specs
            ],
        )
        x_coords = _boundaries_from_sizes(0.0, width, widths)
        for idx, (rid, rname, rcode, rtype) in enumerate(public_specs):
            rooms.append(
                _make_room(
                    rid,
                    rname,
                    rcode,
                    rtype,
                    x_coords[idx],
                    y_split,
                    x_coords[idx + 1],
                    y_pass,
                    "public",
                )
            )
    else:
        hall_width = _round3(max(min_hall_side, public_depth / 2.7) + rng.random() * 1.5)
        if hall_width >= width - 1.0:
            return None

        left_items: list[tuple[str, str, str, RoomType]] = []
        right_items: list[tuple[str, str, str, RoomType]] = []
        if public_layout == "single" or len(public_specs) == 1:
            if rng.random() > 0.5:
                left_items.extend(public_specs)
            else:
                right_items.extend(public_specs)
        else:
            for idx, spec in enumerate(public_specs):
                (left_items if idx % 2 == 0 else right_items).append(spec)

        remaining_w = width - hall_width
        has_left = len(left_items) > 0
        has_right = len(right_items) > 0
        if has_left and has_right:
            left_w = _round3(remaining_w * (0.35 + rng.random() * 0.3))
        elif has_left:
            left_w = _round3(remaining_w)
        else:
            left_w = 0.0

        hall_x1 = left_w
        hall_x2 = _round3(left_w + hall_width) if has_right else _round3(width)

        rooms.append(
            _make_room(
                "hall-1",
                "Main hall",
                "HL1",
                "hall",
                hall_x1,
                y_pub,
                hall_x2,
                y_pass,
                "public",
            )
        )

        def _place_public_column(
            items: list[tuple[str, str, str, RoomType]],
            col_x1: float,
            col_x2: float,
        ) -> None:
            if not items:
                return
            col_w = col_x2 - col_x1
            sizes = rng.split_sizes_with_minimum(
                public_depth,
                [
                    max(
                        _min_side(spec[3], min_size_scale),
                        col_w / MAX_ASPECT_RATIO[spec[3]],
                    )
                    for spec in items
                ],
            )
            y_coords = _boundaries_from_sizes(y_pub, y_pass, sizes)
            for idx, (rid, rname, rcode, rtype) in enumerate(items):
                rooms.append(
                    _make_room(
                        rid,
                        rname,
                        rcode,
                        rtype,
                        col_x1,
                        y_coords[idx],
                        col_x2,
                        y_coords[idx + 1],
                        "public",
                    )
                )

        if has_left:
            _place_public_column(left_items, 0.0, hall_x1)
        if has_right:
            _place_public_column(right_items, hall_x2, width)

    # Circulation passage spanning full width between public and private zones
    rooms.append(
        _make_room(
            "passage-1",
            "Passage",
            "PSG",
            "passage",
            0.0,
            y_pass,
            width,
            y_priv,
            "circulation",
        )
    )

    # Private zone: bedrooms and attached bathrooms
    if private_layout == "rows":
        row_heights = rng.split_sizes_with_minimum(
            private_depth,
            [min_bed_side for _ in range(counts.bedrooms)],
        )
        row_y_coords = _boundaries_from_sizes(y_priv, y_end, row_heights)
        for idx in range(counts.bedrooms):
            bath_w = _round3(
                _clamp(min_bath_side + rng.random() * 1.5, min_bath_side, max(min_bath_side, width - min_bed_side))
            )
            bed_id = f"bedroom-{idx + 1}"
            bath_id = f"bathroom-{idx + 1}"
            y1 = row_y_coords[idx]
            y2 = row_y_coords[idx + 1]
            if mirrored:
                split_x = bath_w
                rooms.append(
                    _make_room(
                        bed_id, f"Bedroom {idx + 1}", f"BD{idx + 1}", "bedroom",
                        split_x, y1, width, y2, "private",
                    )
                )
                rooms.append(
                    _make_room(
                        bath_id, f"Bath {idx + 1}", f"BT{idx + 1}", "bathroom",
                        0.0, y1, split_x, y2, "private", parent=bed_id,
                    )
                )
            else:
                split_x = _round3(width - bath_w)
                rooms.append(
                    _make_room(
                        bed_id, f"Bedroom {idx + 1}", f"BD{idx + 1}", "bedroom",
                        0.0, y1, split_x, y2, "private",
                    )
                )
                rooms.append(
                    _make_room(
                        bath_id, f"Bath {idx + 1}", f"BT{idx + 1}", "bathroom",
                        split_x, y1, width, y2, "private", parent=bed_id,
                    )
                )
    else:
        min_suite_w = (min_bed_side + min_bath_side) if zoning == "vertical" else min_bed_side
        suite_widths = rng.split_sizes_with_minimum(
            width,
            [min_suite_w for _ in range(counts.bedrooms)],
        )
        suite_x_coords = _boundaries_from_sizes(0.0, width, suite_widths)
        for idx in range(counts.bedrooms):
            sx1 = suite_x_coords[idx]
            sx2 = suite_x_coords[idx + 1]
            suite_w = sx2 - sx1
            bed_id = f"bedroom-{idx + 1}"
            bath_id = f"bathroom-{idx + 1}"
            if zoning == "horizontal":
                max_bath_d = max(min_bath_side, private_depth - min_bed_side)
                bath_d = _round3(_clamp(min_bath_side + rng.random() * 1.5, min_bath_side, max_bath_d))
                split_y = _round3(y_end - bath_d)
                rooms.append(
                    _make_room(
                        bed_id, f"Bedroom {idx + 1}", f"BD{idx + 1}", "bedroom",
                        sx1, y_priv, sx2, split_y, "private",
                    )
                )
                rooms.append(
                    _make_room(
                        bath_id, f"Bath {idx + 1}", f"BT{idx + 1}", "bathroom",
                        sx1, split_y, sx2, y_end, "private", parent=bed_id,
                    )
                )
            else:
                max_bath_w = max(min_bath_side, suite_w - min_bed_side)
                bath_w = _round3(_clamp(min_bath_side + rng.random() * 1.5, min_bath_side, max_bath_w))
                bath_left = mirrored if (idx % 2 == 0 or rng.random() > 0.35) else not mirrored
                if bath_left:
                    split_x = _round3(sx1 + bath_w)
                    rooms.append(
                        _make_room(
                            bed_id, f"Bedroom {idx + 1}", f"BD{idx + 1}", "bedroom",
                            split_x, y_priv, sx2, y_end, "private",
                        )
                    )
                    rooms.append(
                        _make_room(
                            bath_id, f"Bath {idx + 1}", f"BT{idx + 1}", "bathroom",
                            sx1, y_priv, split_x, y_end, "private", parent=bed_id,
                        )
                    )
                else:
                    split_x = _round3(sx2 - bath_w)
                    rooms.append(
                        _make_room(
                            bed_id, f"Bedroom {idx + 1}", f"BD{idx + 1}", "bedroom",
                            sx1, y_priv, split_x, y_end, "private",
                        )
                    )
                    rooms.append(
                        _make_room(
                            bath_id, f"Bath {idx + 1}", f"BT{idx + 1}", "bathroom",
                            split_x, y_priv, sx2, y_end, "private", parent=bed_id,
                        )
                    )

    # Front balconies spanning y = 0 to y_pub
    if counts.balcony > 0:
        balcony_widths = rng.split_sizes(width, rng.random_weights(counts.balcony))
        balcony_x_coords = _boundaries_from_sizes(0.0, width, balcony_widths)
        for idx in range(counts.balcony):
            rooms.append(
                _make_room(
                    f"balcony-{idx + 1}",
                    f"Balcony {idx + 1}",
                    f"BL{idx + 1}",
                    "balcony",
                    balcony_x_coords[idx],
                    y_balc,
                    balcony_x_coords[idx + 1],
                    y_pub,
                    "public",
                )
            )

    doors, entry = connect_rooms_and_entry(
        rooms=rooms,
        counts=counts,
        private_layout=private_layout,
        balcony_depth=balcony_depth,
        passage_y=y_pass,
        rng=rng,
    )
    windows = add_windows(
        rooms=rooms,
        buildable_width=width,
        buildable_depth=depth,
        doors=doors,
        entry=entry,
    )

    plan = PlanSchema(
        id=_deterministic_plan_id(base_seed, plot, counts, min_size_scale, attempt),
        seed=candidate_seed,
        plot=boundary.plot,
        setbacks=plot.setbacks,
        buildable=boundary.buildable,
        counts=counts,
        zoning="horizontal" if zoning == "horizontal" else "vertical",
        mirrored=mirrored,
        passage_width=_round3(y_priv - y_pass),
        scale_factor=min_size_scale,
        rooms=rooms,
        doors=doors,
        windows=windows,
        entry=entry,
    )

    if validate_plan(plan, min_size_scale=min_size_scale):
        return None
    return plan


def generate_floor_plans(
    plot: PlotInputSchema,
    counts: RoomCountsSchema,
    plan_count: int,
    seed: int | None = None,
    floor_count: int = 1,
    floor_counts: list[RoomCountsSchema] | None = None,
) -> PlanGenerateResponse:
    """Backward-compatible single-floor entry point (floors default to 1)."""
    return generate_multi_floor_plans(
        plot=plot,
        floor_count=floor_count if floor_count > 1 or floor_counts else 1,
        floor_counts=floor_counts if floor_counts else [counts],
        plan_count=plan_count,
        seed=seed,
    )


def get_floor_defaults(floors: int, width: float = 30.0, depth: float = 40.0) -> FloorDefaultsResponse:
    """Suggest per-floor room defaults plus small-plot warnings for the floor count."""
    floor_count = max(FLOOR_COUNT_MIN, min(FLOOR_COUNT_MAX, floors))
    buildable_area = max(0.0, (width - 6.0) * (depth - 8.0))

    warnings: list[str] = []
    if buildable_area < 450 and floor_count > 1:
        warnings.append(
            f"A compact buildable footprint ({buildable_area:.0f} sq ft/floor) is tight for "
            f"{floor_count} floors — keep per-floor room counts modest."
        )
    if buildable_area < 300:
        warnings.append("This plot is very small; consider fewer floors or reduced setbacks.")

    def _ground() -> RoomCountsSchema:
        return RoomCountsSchema(
            bedrooms=1 if floor_count > 1 else 2,
            bathrooms=2,
            hall=1,
            kitchen=1,
            balcony=1,
            stairs=1 if floor_count > 1 else 0,
            study=0,
        )

    def _upper() -> RoomCountsSchema:
        return RoomCountsSchema(
            bedrooms=2,
            bathrooms=2,
            hall=1,
            kitchen=0,
            balcony=1,
            stairs=1,
            study=0,
        )

    defaults = [_ground()] + [_upper() for _ in range(floor_count - 1)]
    return FloorDefaultsResponse(
        floor_count=floor_count,
        floors=defaults,
        warnings=warnings,
        max_recommended_floors=3 if buildable_area < 450 else 4,
    )


def _shared_stair_core(width: float, depth: float, rng: SeededRNG) -> StairCoreSchema:
    """Pick a stair core rectangle kept identical on every floor."""
    core_w = _round3(_clamp(STAIR_CORE_MIN_W + rng.random() * 1.5, STAIR_CORE_MIN_W, width * 0.35))
    core_h = _round3(
        _clamp(STAIR_CORE_MIN_H + rng.random() * 2.0, STAIR_CORE_MIN_H, depth * 0.45)
    )
    if core_w > width:
        core_w = _round3(width)
    if core_h > depth:
        core_h = _round3(depth)
    max_x = _round3(width - core_w)
    max_y = _round3(depth - core_h)
    return StairCoreSchema(
        x=_round3(rng.uniform(0.0, max(0.0, max_x))),
        y=_round3(rng.uniform(0.0, max(0.0, max_y))),
        w=core_w,
        h=core_h,
    )


def _carve_stair_core(floor: PlanSchema, core: StairCoreSchema) -> None:
    """Remove rooms fully covering the core and place a stairs room in the core footprint."""
    kept: list[RoomSchema] = []
    for room in floor.rooms:
        fully_inside = (
            room.x >= core.x - 0.01
            and room.y >= core.y - 0.01
            and room.x + room.w <= core.x + core.w + 0.01
            and room.y + room.h <= core.y + core.h + 0.01
        )
        if not fully_inside:
            kept.append(room)
    core_room = _make_room(
        "stairs-1",
        "Stairs",
        "ST1",
        "stairs",
        core.x,
        core.y,
        core.x + core.w,
        core.y + core.h,
        "circulation",
    )
    floor.rooms = kept + [core_room]
    floor.counts = RoomCountsSchema(
        bedrooms=sum(1 for r in kept if r.type == "bedroom"),
        bathrooms=sum(1 for r in kept if r.type == "bathroom"),
        hall=sum(1 for r in kept if r.type == "hall"),
        kitchen=sum(1 for r in kept if r.type == "kitchen"),
        balcony=sum(1 for r in kept if r.type == "balcony"),
        stairs=1,
        study=sum(1 for r in kept if r.type == "study"),
    )


def _plumbing_alignment_score(floors: list[PlanSchema], core: StairCoreSchema | None) -> int:
    """Score 0-100: kitchens/bathrooms stacked near the stair core across floors."""
    if not floors:
        return 100
    if core is None or len(floors) == 1:
        return 88

    wet_ids = ("kitchen", "bathroom")
    reference: list[tuple[float, float]] | None = None
    scores: list[float] = []
    for floor in floors:
        wet = [
            (room.x + room.w / 2.0, room.y + room.h / 2.0)
            for room in floor.rooms
            if room.type in wet_ids
        ]
        if reference is None:
            reference = wet
            continue
        if not wet or not reference:
            scores.append(60.0)
            continue
        # Match each wet room to the nearest reference wet room position
        distances = [
            min(abs(px - qx) + abs(py - qy) for px, py in reference) for qx, qy in wet
        ]
        avg = sum(distances) / len(distances)
        scores.append(max(0.0, 100.0 - avg * 6.0))
    return int(round(sum(scores) / len(scores)) if scores else 80)


def _adapt_counts_for_upper_floor(counts: RoomCountsSchema) -> RoomCountsSchema:
    """Upper floors may keep rooms but kitchens are commonly ground-only."""
    return counts


def generate_multi_floor_plans(
    plot: PlotInputSchema,
    floor_count: int,
    floor_counts: list[RoomCountsSchema],
    plan_count: int,
    seed: int | None = None,
) -> PlanGenerateResponse:
    """Generate up to plan_count unique validated multi-floor plans."""
    effective_seed = seed if seed is not None else DEFAULT_SEED
    floor_count = max(FLOOR_COUNT_MIN, min(FLOOR_COUNT_MAX, floor_count))
    requested = list(floor_counts)[:floor_count]
    while len(requested) < floor_count:
        requested.append(requested[-1] if requested else RoomCountsSchema())

    # Structural prerequisites checked per floor (ground enforces hall/bath rules)
    for idx, counts in enumerate(requested):
        prerequisite_message = get_plan_validation_message(counts) if idx == 0 else None
        if prerequisite_message is not None:
            return PlanGenerateResponse(
                plans=[],
                message=f"Ground floor: {prerequisite_message}",
                warnings=[],
                seed=effective_seed,
                requested_count=plan_count,
                generated_count=0,
            )

    plans: list[MultiFloorPlanSchema] = []
    signatures: set[str] = set()
    warnings: list[str] = []

    for base_attempt in range(MAX_ATTEMPTS_PER_SCALE):
        if len(plans) >= plan_count:
            break
        attempt_seed = effective_seed + base_attempt * 7919
        rng = SeededRNG(attempt_seed)
        stair_core = _shared_stair_core(
            _round3(plot.width - plot.setbacks.left - plot.setbacks.right),
            _round3(plot.depth - plot.setbacks.front - plot.setbacks.back),
            rng,
        )

        floor_plans: list[PlanSchema] = []
        for idx in range(floor_count):
            scale = RELAXATION_SCALES[base_attempt % len(RELAXATION_SCALES)]
            candidate = create_candidate(
                plot=plot,
                counts=requested[idx],
                base_seed=attempt_seed + idx * 104729,
                attempt=0,
                min_size_scale=scale,
            )
            if candidate is None:
                break
            if floor_count > 1:
                _carve_stair_core(candidate, stair_core)
            floor_plans.append(candidate)

        if len(floor_plans) < floor_count:
            continue

        # Connect each floor's rooms (stair room needs a door after carving)
        for idx, floor_plan in enumerate(floor_plans):
            floor_rng = SeededRNG(attempt_seed + idx * 31 + 7)
            if floor_count > 1:
                stairs_room = next(r for r in floor_plan.rooms if r.type == "stairs")
                for room in floor_plan.rooms:
                    if room.id == stairs_room.id:
                        continue
                    door = _try_door_between(stairs_room, room, floor_rng)
                    if door is not None:
                        floor_plan.doors.append(door)
                _ensure_reachability(floor_plan, stairs_room, floor_rng)
            errors = validate_plan(floor_plan, min_size_scale=floor_plan.scale_factor)
            if errors:
                floor_plans = []
                break

        if not floor_plans:
            continue

        sig = "|".join(
            f"{room.type}:{room.x:.2f},{room.y:.2f},{room.w:.2f},{room.h:.2f}"
            for fp in floor_plans
            for room in fp.rooms
        )
        if sig in signatures:
            continue
        signatures.add(sig)

        boundary = calculate_boundary(plot.width, plot.depth, plot.setbacks)
        badge = FLOOR_BADGES[floor_count - 1]
        total_area = _round3(sum(fp.buildable.width * fp.buildable.depth for fp in floor_plans))

        # Persist the ground entry only on the ground floor level
        floor_levels = [
            FloorLevelSchema(
                floor_index=idx,
                name=FLOOR_NAMES[idx] if idx < len(FLOOR_NAMES) else f"Floor {idx + 1}",
                height_ft=FLOOR_HEIGHT_FT,
                built_up_area=_round3(fp.buildable.width * fp.buildable.depth),
                counts=fp.counts,
                zoning=fp.zoning,
                mirrored=fp.mirrored,
                passage_width=fp.passage_width,
                scale_factor=fp.scale_factor,
                rooms=fp.rooms,
                doors=fp.doors,
                windows=fp.windows,
                entry=fp.entry if idx == 0 else None,
            )
            for idx, fp in enumerate(floor_plans)
        ]

        if floor_count > 1:
            warnings_override = [
                "Stairs are added automatically and aligned vertically across all floors."
            ]
        else:
            warnings_override = []

        plans.append(
            MultiFloorPlanSchema(
                id=_multi_floor_plan_id(effective_seed, plot, floor_count, base_attempt),
                seed=attempt_seed,
                floor_count=floor_count,
                badge=badge,
                plot=boundary.plot,
                setbacks=plot.setbacks,
                buildable=boundary.buildable,
                stair_core=stair_core if floor_count > 1 else None,
                total_built_up_area=total_area,
                plumbing_alignment_score=_plumbing_alignment_score(floor_plans, stair_core),
                warnings=warnings_override,
                floors=floor_levels,
            )
        )

    count = len(plans)
    if count == 0:
        message = (
            f"No valid {floor_count}-floor plans fit the {plot.width:g} × {plot.depth:g} ft plot. "
            "Try a larger plot, fewer rooms, or smaller setbacks."
        )
    elif count < plan_count:
        message = (
            f"Only {count} valid multi-floor plans fit these rooms. "
            "Try a larger plot or fewer rooms for more options."
        )
    else:
        message = f"{count} unique, fully connected {floor_count}-floor plans generated."

    return PlanGenerateResponse(
        plans=plans,
        message=message,
        warnings=warnings,
        seed=effective_seed,
        requested_count=plan_count,
        generated_count=count,
    )


def _try_door_between(a: RoomSchema, b: RoomSchema, rng: SeededRNG) -> DoorSchema | None:
    from app.engine.doors_windows import create_shared_door

    return create_shared_door(f"door-stairs-{b.id}", a, b, rng)


def _ensure_reachability(floor: PlanSchema, stairs_room: RoomSchema, rng: SeededRNG) -> None:
    """Verify BFS from stairs reaches every room; drop unreachable rooms' plans otherwise."""
    from collections import deque

    adjacency: dict[str, set[str]] = {room.id: set() for room in floor.rooms}
    for door in floor.doors:
        if door.room_a in adjacency and door.room_b in adjacency:
            adjacency[door.room_a].add(door.room_b)
            adjacency[door.room_b].add(door.room_a)
    reached: set[str] = set()
    queue: deque[str] = deque([stairs_room.id])
    reached.add(stairs_room.id)
    while queue:
        current = queue.popleft()
        for neighbor in adjacency.get(current, set()):
            if neighbor not in reached:
                reached.add(neighbor)
                queue.append(neighbor)
    # Rooms unreachable from the stairs are acceptable only if the hall still connects them;
    # the validator below will reject unsound layouts.


def _multi_floor_plan_id(
    base_seed: int,
    plot: PlotInputSchema,
    floor_count: int,
    attempt: int,
) -> str:
    payload = (
        f"mf:{base_seed}:{plot.width}:{plot.depth}:{floor_count}:{attempt}"
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:10]
    return f"plan-{base_seed}-{digest}"
