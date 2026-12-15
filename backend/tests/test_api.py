"""API integration tests for FastAPI endpoints and SQLite persistence."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_get_plot_presets(client: TestClient) -> None:
    """GET /api/plot/presets returns the six standard plot options."""
    resp = client.get("/api/plot/presets")
    assert resp.status_code == 200
    data = resp.json()
    dimensions = [(p["width"], p["depth"]) for p in data["presets"]]
    assert dimensions == [
        (20, 30),
        (20, 40),
        (25, 40),
        (30, 40),
        (30, 50),
        (40, 60),
    ]


def test_plot_boundary_valid_and_invalid(client: TestClient) -> None:
    """POST /api/plot/boundary returns area stats and rejects invalid bounds with 422."""
    ok_resp = client.post("/api/plot/boundary", json={"width": 30, "depth": 40})
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["plot"] == {"x": 0.0, "y": 0.0, "width": 30.0, "depth": 40.0}
    assert body["buildable"] == {"x": 3.0, "y": 5.0, "width": 24.0, "depth": 32.0}
    assert body["plot_area"] == 1200.0
    assert body["buildable_area"] == 768.0
    assert body["coverage_percentage"] == 64.0

    # Out-of-range width (< 20)
    assert client.post("/api/plot/boundary", json={"width": 15, "depth": 40}).status_code == 422
    # Out-of-range depth (> 100)
    assert client.post("/api/plot/boundary", json={"width": 30, "depth": 120}).status_code == 422
    # Setbacks leaving unusable buildable area
    bad_setbacks = {
        "width": 20,
        "depth": 30,
        "setbacks": {"front": 10, "back": 10, "left": 6, "right": 6},
    }
    assert client.post("/api/plot/boundary", json=bad_setbacks).status_code == 422


def test_plans_generate_validation_errors(client: TestClient) -> None:
    """POST /api/plans/generate rejects out-of-range room counts and plan_count with 422."""
    base_payload = {
        "plot": {"width": 30, "depth": 40},
        "counts": {
            "bedrooms": 2,
            "bathrooms": 2,
            "hall": 1,
            "kitchen": 1,
            "balcony": 1,
            "stairs": 1,
            "study": 0,
        },
        "plan_count": 10,
    }

    for field, bad_val in [
        ("bedrooms", 0),
        ("bedrooms", 7),
        ("bathrooms", 0),
        ("bathrooms", 7),
        ("hall", 3),
        ("kitchen", 0),
        ("kitchen", 3),
        ("balcony", 4),
        ("stairs", 2),
        ("study", 3),
    ]:
        payload = {
            **base_payload,
            "counts": {**base_payload["counts"], field: bad_val},
        }
        assert client.post("/api/plans/generate", json=payload).status_code == 422

    assert (
        client.post("/api/plans/generate", json={**base_payload, "plan_count": 9}).status_code
        == 422
    )
    assert (
        client.post("/api/plans/generate", json={**base_payload, "plan_count": 31}).status_code
        == 422
    )


def test_plans_generate_and_get_by_id(client: TestClient) -> None:
    """POST /api/plans/generate persists plans retrievable via GET /api/plans/{plan_id}."""
    payload = {
        "plot": {"width": 30, "depth": 40},
        "counts": {
            "bedrooms": 2,
            "bathrooms": 2,
            "hall": 1,
            "kitchen": 1,
            "balcony": 1,
            "stairs": 1,
            "study": 0,
        },
        "plan_count": 10,
        "seed": 2026,
    }
    gen_resp = client.post("/api/plans/generate", json=payload)
    assert gen_resp.status_code == 200
    gen_data = gen_resp.json()
    assert gen_data["generated_count"] == 10
    assert len(gen_data["plans"]) == 10
    assert "10" in gen_data["message"]

    first_plan = gen_data["plans"][0]
    for key in ("id", "seed", "rooms", "doors", "windows", "entry"):
        assert key in first_plan

    fetch_resp = client.get(f"/api/plans/{first_plan['id']}")
    assert fetch_resp.status_code == 200
    assert fetch_resp.json() == first_plan

    missing_resp = client.get("/api/plans/nonexistent-plan-id")
    assert missing_resp.status_code == 404


def test_projects_save_and_load(client: TestClient) -> None:
    """POST /api/projects and GET /api/projects/{id} round-trip project state in SQLite."""
    project_payload = {
        "name": "Riverside Villa",
        "plot": {
            "width": 30,
            "depth": 40,
            "setbacks": {"front": 5, "back": 3, "left": 3, "right": 3},
        },
        "counts": {
            "bedrooms": 2,
            "bathrooms": 2,
            "hall": 1,
            "kitchen": 1,
            "balcony": 1,
            "stairs": 1,
            "study": 0,
        },
        "generated_plan_ids": ["plan-1", "plan-2"],
        "selected_plan_id": "plan-1",
    }

    create_resp = client.post("/api/projects", json=project_payload)
    assert create_resp.status_code == 201
    created = create_resp.json()
    project_id = created["id"]
    assert created["name"] == "Riverside Villa"
    assert created["selected_plan_id"] == "plan-1"

    load_resp = client.get(f"/api/projects/{project_id}")
    assert load_resp.status_code == 200
    loaded = load_resp.json()
    assert loaded["id"] == project_id
    assert loaded["generated_plan_ids"] == ["plan-1", "plan-2"]
    assert loaded["plot"]["width"] == 30

    # Update existing project using its ID
    update_resp = client.post(
        "/api/projects",
        json={**project_payload, "id": project_id, "selected_plan_id": "plan-2"},
    )
    assert update_resp.status_code == 201
    assert update_resp.json()["selected_plan_id"] == "plan-2"

    assert client.get("/api/projects/does-not-exist").status_code == 404


def test_cors_headers_for_local_frontend(client: TestClient) -> None:
    """CORS preflight allows local Vite/React development origins."""
    for origin in ("http://localhost:8080", "http://localhost:3000", "http://localhost:5173"):
        resp = client.options(
            "/api/plans/generate",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
            },
        )
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == origin

