import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_BOUNDARY,
  DEFAULT_PLOT,
  DEFAULT_PRESETS,
  DEFAULT_REQUIREMENTS,
  DEFAULT_SETBACKS,
  type FloorPlan,
} from "@/types/planner";
import { usePlannerStore } from "./planner";

function makeMultiFloorPlan(id: string, plumbingScore: number): FloorPlan {
  return {
    id,
    seed: 2026,
    floor_count: 2,
    badge: "G+1",
    plot: { x: 0, y: 0, width: 30, depth: 40 },
    setbacks: { ...DEFAULT_SETBACKS },
    buildable: { x: 3, y: 5, width: 24, depth: 32 },
    stair_core: { x: 18, y: 4, w: 6, h: 10 },
    total_built_up_area: 1536,
    plumbing_alignment_score: plumbingScore,
    warnings: [],
    floors: [
      {
        floor_index: 0,
        name: "Ground",
        height_ft: 9.5,
        built_up_area: 768,
        counts: { ...DEFAULT_REQUIREMENTS, bedrooms: 1, stairs: 1 },
        zoning: "horizontal",
        mirrored: false,
        passage_width: 3.5,
        scale_factor: 1.0,
        rooms: [
          {
            id: "hall-1",
            type: "hall",
            name: "Main hall",
            code: "HL1",
            zone: "public",
            x: 0,
            y: 0,
            w: 18,
            h: 32,
            parent: null,
          },
          {
            id: "stairs-1",
            type: "stairs",
            name: "Stairs",
            code: "ST1",
            zone: "public",
            x: 18,
            y: 4,
            w: 6,
            h: 10,
            parent: null,
          },
        ],
        doors: [],
        windows: [],
        entry: { room: "hall-1", side: "front", x: 9, y: 0, width: 3.5 },
      },
      {
        floor_index: 1,
        name: "First",
        height_ft: 9.5,
        built_up_area: 768,
        counts: { ...DEFAULT_REQUIREMENTS, bedrooms: 2, kitchen: 0, stairs: 1 },
        zoning: "horizontal",
        mirrored: false,
        passage_width: 3.5,
        scale_factor: 1.0,
        rooms: [
          {
            id: "hall-1",
            type: "hall",
            name: "Lounge",
            code: "HL1",
            zone: "public",
            x: 0,
            y: 0,
            w: 18,
            h: 32,
            parent: null,
          },
          {
            id: "stairs-1",
            type: "stairs",
            name: "Stairs",
            code: "ST1",
            zone: "public",
            x: 18,
            y: 4,
            w: 6,
            h: 10,
            parent: null,
          },
        ],
        doors: [],
        windows: [],
        entry: null,
      },
    ],
  };
}

describe("planner store", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePlannerStore.setState({
      activeStep: 0,
      projectId: null,
      presets: DEFAULT_PRESETS,
      plot: { ...DEFAULT_PLOT },
      setbacks: { ...DEFAULT_SETBACKS },
      boundary: { ...DEFAULT_BOUNDARY },
      plotLoading: false,
      plotError: null,
      floorCount: 1,
      activeFloorTab: 0,
      floorRequirements: [{ ...DEFAULT_REQUIREMENTS }],
      suggestedDefaults: [{ ...DEFAULT_REQUIREMENTS }],
      defaultsLoading: false,
      floorWarnings: [],
      requestedPlans: 10,
      plans: [],
      selectedPlanId: null,
      usedPlanId: null,
      usedPlan: null,
      selectedDetailFloorIndex: 0,
      isGenerating: false,
      generationError: null,
      generationMessage: null,
      pendingPlanReset: null,
    });
  });

  it("sets plotError and keeps previous plot when /api/plot/boundary rejects invalid setbacks", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: [{ msg: "Setbacks leave an unusable buildable area." }],
        }),
        { status: 422, headers: { "Content-Type": "application/json" } },
      ),
    );

    usePlannerStore.setState({
      plot: { width: 40, depth: 60 },
      setbacks: { front: 5, back: 3, left: 15, right: 15 },
    });

    await usePlannerStore.getState().setPlot({ width: 20, depth: 30 });
    expect(usePlannerStore.getState().plot).toEqual({ width: 40, depth: 60 });
    expect(usePlannerStore.getState().plotError).toContain("unusable buildable area");
    expect(usePlannerStore.getState().plotLoading).toBe(false);
  });

  it("loads /api/floors/defaults when floorCount changes while preserving existing floor counts", async () => {
    usePlannerStore.getState().setFloorRequirement(0, "study", 2);
    usePlannerStore.getState().setFloorRequirement(0, "stairs", 0);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          floor_count: 3,
          floors: [
            { bedrooms: 1, bathrooms: 2, hall: 1, kitchen: 1, balcony: 1, stairs: 1, study: 0 },
            { bedrooms: 3, bathrooms: 2, hall: 1, kitchen: 0, balcony: 1, stairs: 1, study: 1 },
            { bedrooms: 2, bathrooms: 2, hall: 1, kitchen: 0, balcony: 2, stairs: 1, study: 0 },
          ],
          warnings: ["3 floors on this plot may require compact stair placement."],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await usePlannerStore.getState().setFloorCount(3);
    const state = usePlannerStore.getState();

    expect(state.floorCount).toBe(3);
    expect(state.floorRequirements).toHaveLength(3);
    // Ground keeps custom study=2, while stairs becomes auto-enabled (1)
    expect(state.floorRequirements[0]?.study).toBe(2);
    expect(state.floorRequirements[0]?.stairs).toBe(1);
    // New upper floors receive backend defaults
    expect(state.floorRequirements[1]?.bedrooms).toBe(3);
    expect(state.floorRequirements[2]?.balcony).toBe(2);
    expect(state.floorWarnings).toContain(
      "3 floors on this plot may require compact stair placement.",
    );
  });

  it("supports copying from previous floor and resetting a floor", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          floor_count: 2,
          floors: [
            { bedrooms: 1, bathrooms: 2, hall: 1, kitchen: 1, balcony: 1, stairs: 1, study: 0 },
            { bedrooms: 2, bathrooms: 2, hall: 1, kitchen: 0, balcony: 1, stairs: 1, study: 0 },
          ],
          warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await usePlannerStore.getState().setFloorCount(2);
    usePlannerStore.getState().setFloorRequirement(0, "bedrooms", 3);
    usePlannerStore.getState().copyFromPreviousFloor(1);
    expect(usePlannerStore.getState().floorRequirements[1]?.bedrooms).toBe(3);

    usePlannerStore.getState().resetFloor(1);
    expect(usePlannerStore.getState().floorRequirements[1]?.bedrooms).toBe(2);
  });

  it("sorts generated plans by plumbing alignment score descending and requires confirmation before clearing", async () => {
    const lowScore = makeMultiFloorPlan("plan-low", 68);
    const highScore = makeMultiFloorPlan("plan-high", 96);

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            plans: [lowScore, highScore],
            message: "2 multi-floor plans generated.",
            warnings: [],
            seed: 2026,
            requested_count: 10,
            generated_count: 2,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "proj-1",
            name: "My First Home",
            plot: { width: 30, depth: 40, setbacks: DEFAULT_SETBACKS },
            counts: DEFAULT_REQUIREMENTS,
            generated_plan_ids: ["plan-high", "plan-low"],
            selected_plan_id: "plan-high",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "proj-1",
            name: "My First Home",
            plot: { width: 30, depth: 40, setbacks: DEFAULT_SETBACKS },
            counts: DEFAULT_REQUIREMENTS,
            generated_plan_ids: ["plan-high", "plan-low"],
            selected_plan_id: "plan-high",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      );

    await usePlannerStore.getState().generatePlans();
    const afterGenerate = usePlannerStore.getState();
    expect(afterGenerate.plans.map((p) => p.id)).toEqual(["plan-high", "plan-low"]);
    expect(afterGenerate.selectedPlanId).toBe("plan-high");

    await usePlannerStore.getState().applySelectedPlan();
    expect(usePlannerStore.getState().usedPlan?.id).toBe("plan-high");

    // Attempt to change room count -> triggers pendingPlanReset confirmation without clearing yet
    usePlannerStore.getState().setFloorRequirement(0, "bedrooms", 4);
    expect(usePlannerStore.getState().pendingPlanReset).not.toBeNull();
    expect(usePlannerStore.getState().plans).toHaveLength(2);

    // Cancelling keeps plans and original counts
    usePlannerStore.getState().cancelPendingPlanReset();
    expect(usePlannerStore.getState().pendingPlanReset).toBeNull();
    expect(usePlannerStore.getState().plans).toHaveLength(2);
    expect(usePlannerStore.getState().floorRequirements[0]?.bedrooms).toBe(2);

    // Confirming clears plans and applies change
    usePlannerStore.getState().setFloorRequirement(0, "bedrooms", 4);
    await usePlannerStore.getState().confirmPendingPlanReset();
    expect(usePlannerStore.getState().plans).toEqual([]);
    expect(usePlannerStore.getState().usedPlan).toBeNull();
    expect(usePlannerStore.getState().floorRequirements[0]?.bedrooms).toBe(4);
  });

  it("captures generationError when backend request fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Network error"));

    await usePlannerStore.getState().generatePlans();
    expect(usePlannerStore.getState().isGenerating).toBe(false);
    expect(usePlannerStore.getState().plans).toEqual([]);
    expect(usePlannerStore.getState().generationError).toContain("House Planner backend");
  });
});
