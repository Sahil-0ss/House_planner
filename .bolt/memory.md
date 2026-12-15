# Project memory

## Product intent & audience

- "House Planner": multi-step wizard front end for generating residential floor plans (Steps 1–6), backed by a FastAPI backend.
- Supports 1–4 floors via new plan format: `floors[]`, `stair_core`, `total_built_up_area`, `plumbing_alignment_score`, `warnings[]`.
- Users configure floors/rooms in Step 2, generate 10–30 blueprint options, compare in a grid, inspect in 2D/3D detail panel, and save a chosen plan to the wizard summary used by Steps 3–6.

## Brand personality & voice

- (Inferred) Practical, technical, reassuring — precise measurements, clear status/feedback text, plain labels like "G+2", "Use this plan".

## Visual design & UX direction

- Established design system retained; new UI classes live in `frontend/src/styles.css`.
- Step 2: floor-count cards (Ground only / G+1 / G+2 / G+3) at top, then horizontally scrollable floor tabs (Ground–Third), each with its own room counters (bedroom, bathroom, hall, kitchen, balcony, stairs, study). Stairs locked to 1 and shown as "auto-aligned" when floors > 1.
- Live summary of rooms per floor, total rooms, built-up estimate; info notes when backend returns plot limits/warnings.
- Blueprint grid: ground-floor thumbnails, floor-count badge, hover/tap mini floor switcher, plumbing alignment score label, sorted best-first.
- Detail: 2D floor tabs with labelled rooms, sizes, door swing arcs, windows, ground-only main entry, stair core outlined consistently; 3D (Three.js) with stacked floors, exploded-view slider, wall height toggle, roof/terrace toggle, drag rotate, pinch/scroll zoom, auto-rotate stopping on interaction; selected floor highlighted in both views.
- Mobile friendly (scrollable tabs, touch exploded view); accessible controls; explicit empty/loading/error states; confirmation dialog before edits clear generated plans.

## Decisions, constraints & rationale

- Shared store (`frontend/src/store/planner.ts`) holds floors, per-floor counts, generated plans, selected plan — consumed by Steps 3–6; floor-count/room edits clear plans (with confirmation) to avoid stale results.
- Front end degrades gracefully: built-in floor defaults used if `/api/floors/defaults` is unavailable; real multi-floor plans require the updated backend.
- "Changing floors keeps counts already entered for surviving floors"; "Copy from previous floor" / "Reset floor" per tab.
- Tests (8, passing), typecheck, and production build verified green.

## Open questions & assumptions

- Workspace backend copy appears to still be the old single-floor version (no `/api/floors/defaults`, no `stair_core`) — needs the updated backend deployed/running.
- Floor height and exploded-view spacing values are front-end assumptions; confirm against backend geometry.