import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlannerStore } from "@/store/planner";
import {
  DEFAULT_BOUNDARY,
  DEFAULT_PLOT,
  DEFAULT_PRESETS,
  DEFAULT_REQUIREMENTS,
  DEFAULT_SETBACKS,
} from "@/types/planner";
import { RoomsStep } from "./RoomsStep";

describe("RoomsStep multi-floor controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePlannerStore.setState({
      activeStep: 1,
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

  afterEach(() => {
    cleanup();
  });

  it("renders 4 floor selector cards, loads defaults on selection, and switches floor tabs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          floor_count: 3,
          floors: [
            { bedrooms: 1, bathrooms: 2, hall: 1, kitchen: 1, balcony: 1, stairs: 1, study: 0 },
            { bedrooms: 2, bathrooms: 2, hall: 1, kitchen: 0, balcony: 1, stairs: 1, study: 0 },
            { bedrooms: 2, bathrooms: 1, hall: 1, kitchen: 0, balcony: 2, stairs: 1, study: 1 },
          ],
          warnings: ["G+2 layout verified for 30x40 plot."],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<RoomsStep />);

    expect(screen.getByRole("button", { name: /Ground only/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /G\+1/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /G\+2/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /G\+3/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /G\+2/i }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Second/i })).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Stairs are added automatically and aligned vertically across all 3 floors/i),
    ).toBeInTheDocument();
    expect(screen.getByText("G+2 layout verified for 30x40 plot.")).toBeInTheDocument();
    expect(screen.getByText("2,304 sq ft")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Second/i }));
    expect(screen.getByLabelText("Second Study room count")).toHaveTextContent("1");
  });

  it("renders blueprint cards sorted by plumbing score with badges and confirmation before clearing", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          plans: [
            {
              id: "plan-b",
              seed: 2026,
              floor_count: 2,
              badge: "G+1",
              plot: { x: 0, y: 0, width: 30, depth: 40 },
              setbacks: DEFAULT_SETBACKS,
              buildable: { x: 3, y: 5, width: 24, depth: 32 },
              stair_core: { x: 18, y: 4, w: 6, h: 10 },
              total_built_up_area: 1536,
              plumbing_alignment_score: 72,
              warnings: [],
              floors: [
                {
                  floor_index: 0,
                  name: "Ground",
                  height_ft: 9.5,
                  built_up_area: 768,
                  counts: DEFAULT_REQUIREMENTS,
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
                      w: 24,
                      h: 32,
                      parent: null,
                    },
                  ],
                  doors: [],
                  windows: [],
                  entry: { room: "hall-1", side: "front", x: 12, y: 0, width: 3.5 },
                },
                {
                  floor_index: 1,
                  name: "First",
                  height_ft: 9.5,
                  built_up_area: 768,
                  counts: DEFAULT_REQUIREMENTS,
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
                      w: 24,
                      h: 32,
                      parent: null,
                    },
                  ],
                  doors: [],
                  windows: [],
                  entry: null,
                },
              ],
            },
            {
              id: "plan-a",
              seed: 2027,
              floor_count: 2,
              badge: "G+1",
              plot: { x: 0, y: 0, width: 30, depth: 40 },
              setbacks: DEFAULT_SETBACKS,
              buildable: { x: 3, y: 5, width: 24, depth: 32 },
              stair_core: { x: 18, y: 4, w: 6, h: 10 },
              total_built_up_area: 1536,
              plumbing_alignment_score: 94,
              warnings: [],
              floors: [
                {
                  floor_index: 0,
                  name: "Ground",
                  height_ft: 9.5,
                  built_up_area: 768,
                  counts: DEFAULT_REQUIREMENTS,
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
                      w: 24,
                      h: 32,
                      parent: null,
                    },
                  ],
                  doors: [],
                  windows: [],
                  entry: { room: "hall-1", side: "front", x: 12, y: 0, width: 3.5 },
                },
                {
                  floor_index: 1,
                  name: "First",
                  height_ft: 9.5,
                  built_up_area: 768,
                  counts: DEFAULT_REQUIREMENTS,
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
                      w: 24,
                      h: 32,
                      parent: null,
                    },
                  ],
                  doors: [],
                  windows: [],
                  entry: null,
                },
              ],
            },
          ],
          message: "2 plans generated.",
          warnings: [],
          seed: 2026,
          requested_count: 10,
          generated_count: 2,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<RoomsStep />);
    fireEvent.click(screen.getByRole("button", { name: /Generate floor plans/i }));

    await waitFor(() => {
      expect(screen.getByText(/Plumbing 94%/i)).toBeInTheDocument();
    });

    const cards = screen.getAllByRole("button", { name: /View blueprint/i });
    expect(cards[0]).toHaveAttribute("aria-label", expect.stringContaining("94%"));
    expect(cards[1]).toHaveAttribute("aria-label", expect.stringContaining("72%"));

    // Changing a room count after plans exist opens confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: /Add bedrooms on Ground floor/i }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/Clear generated blueprints\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Keep current plans/i }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText(/Plumbing 94%/i)).toBeInTheDocument();
  });
});
