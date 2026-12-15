# House Planner Backend

Python 3.11+ FastAPI backend for **House Planner** (Step 1: Plot & Boundary, Step 2: Rooms & Blueprints, and SQLite project persistence).

## Folder Structure

```text
backend/
  app/
    main.py            # FastAPI app, routers, CORS, SQLite lifespan init
    api/
      plot.py          # GET /api/plot/presets, POST /api/plot/boundary
      plans.py         # POST /api/plans/generate, GET /api/plans/{plan_id}
      projects.py      # POST /api/projects, GET /api/projects/{id}
    engine/
      layout.py        # Seeded layout generator + progressive relaxation
      rules.py         # Overlap, coverage, aspect ratio, BFS connectivity checks
      doors_windows.py # Interior doors, front main entry, exterior windows
      rng.py           # Deterministic seeded RNG helpers
    models/
      schemas.py       # Pydantic v2 request/response schemas
      db.py            # SQLAlchemy SQLite models and session dependency
    core/
      config.py        # Plot bounds, setbacks, room limits, minimum sizes
  tests/
    conftest.py
    test_engine.py
    test_api.py
  requirements.txt
  README.md
```

## Setup & Install

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
```

## Run the Server

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive API docs are available at `http://localhost:8000/docs`.

## Run Tests

```bash
cd backend
pytest -v
```
