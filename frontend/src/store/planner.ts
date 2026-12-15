import { create } from "zustand";
import {
  calculatePlotBoundary,
  fetchFloorDefaults,
  fetchPlotPresets,
  generateFloorPlansApi,
  saveProjectApi,
} from "@/lib/api";
import {
  createFallbackFloorDefaults,
  DEFAULT_BOUNDARY,
  DEFAULT_PLOT,
  DEFAULT_PRESETS,
  DEFAULT_REQUIREMENTS,
  DEFAULT_SETBACKS,
  FLOOR_LABELS,
  type FloorCount,
  type FloorPlan,
  type Plot,
  type PlotBoundaryResponse,
  type PlotPreset,
  type RoomRequirements,
  type Setbacks,
} from "@/types/planner";

export interface PendingPlanReset {
  description: string;
  apply: () => Promise<void> | void;
}

interface PlannerState {
  activeStep: number;
  projectId: string | null;
  presets: PlotPreset[];
  plot: Plot;
  setbacks: Setbacks;
  boundary: PlotBoundaryResponse;
  plotLoading: boolean;
  plotError: string | null;

  floorCount: FloorCount;
  activeFloorTab: number;
  floorRequirements: RoomRequirements[];
  suggestedDefaults: RoomRequirements[];
  defaultsLoading: boolean;
  floorWarnings: string[];

  requestedPlans: number;
  plans: FloorPlan[];
  selectedPlanId: string | null;
  usedPlanId: string | null;
  usedPlan: FloorPlan | null;
  selectedDetailFloorIndex: number;
  isGenerating: boolean;
  generationError: string | null;
  generationMessage: string | null;
  pendingPlanReset: PendingPlanReset | null;

  setActiveStep: (step: number) => void;
  setActiveFloorTab: (index: number) => void;
  setSelectedDetailFloorIndex: (index: number) => void;
  loadPresets: () => Promise<void>;
  setPlot: (plot: Plot) => Promise<void>;
  setSetback: (side: keyof Setbacks, value: number) => Promise<void>;

  setFloorCount: (count: FloorCount) => Promise<void>;
  setFloorRequirement: (
    floorIndex: number,
    room: keyof RoomRequirements,
    value: number,
  ) => void;
  copyFromPreviousFloor: (floorIndex: number) => void;
  resetFloor: (floorIndex: number) => void;
  confirmPendingPlanReset: () => Promise<void>;
  cancelPendingPlanReset: () => void;

  setRequestedPlans: (count: number) => void;
  generatePlans: () => Promise<void>;
  selectPlan: (id: string) => void;
  applySelectedPlan: () => Promise<void>;
}

const clearedPlans = {
  plans: [] as FloorPlan[],
  selectedPlanId: null as string | null,
  usedPlanId: null as string | null,
  usedPlan: null as FloorPlan | null,
  selectedDetailFloorIndex: 0,
  generationError: null as string | null,
  generationMessage: null as string | null,
};

let boundaryRequestSeq = 0;
let defaultsRequestSeq = 0;

function enforceMultiFloorStairs(
  counts: RoomRequirements,
  floorCount: FloorCount,
): RoomRequirements {
  return floorCount > 1 ? { ...counts, stairs: 1 } : counts;
}

export const usePlannerStore = create<PlannerState>((set, get) => {
  const applyFloorCountChange = async (nextCount: FloorCount) => {
    const current = get();
    const prevCount = current.floorCount;
    const fallbackDefaults = createFallbackFloorDefaults(nextCount);

    // Keep counts for floors that remain, populate new floors with fallback first
    const nextFloorRequirements: RoomRequirements[] = Array.from(
      { length: nextCount },
      (_, idx) => {
        const existing = idx < prevCount ? current.floorRequirements[idx] : undefined;
        const base = existing ? { ...existing } : { ...fallbackDefaults[idx]! };
        return enforceMultiFloorStairs(base, nextCount);
      },
    );

    const requestId = ++defaultsRequestSeq;
    set({
      floorCount: nextCount,
      activeFloorTab: Math.min(current.activeFloorTab, nextCount - 1),
      floorRequirements: nextFloorRequirements,
      suggestedDefaults: fallbackDefaults,
      defaultsLoading: true,
      floorWarnings: [],
      ...clearedPlans,
    });

    try {
      const defaultsResp = await fetchFloorDefaults(nextCount, current.plot);
      if (requestId !== defaultsRequestSeq) return;

      // Apply fetched defaults only to newly added floors, preserving existing floor counts
      set((state) => {
        const updatedFloors = state.floorRequirements.map((counts, idx) => {
          if (idx >= prevCount && defaultsResp.floors[idx]) {
            return enforceMultiFloorStairs({ ...defaultsResp.floors[idx]! }, nextCount);
          }
          return enforceMultiFloorStairs(counts, nextCount);
        });
        return {
          floorRequirements: updatedFloors,
          suggestedDefaults: defaultsResp.floors,
          defaultsLoading: false,
          floorWarnings: defaultsResp.warnings,
        };
      });
    } catch {
      if (requestId !== defaultsRequestSeq) return;
      set({ defaultsLoading: false });
    }
  };

  const applyFloorRequirement = (
    floorIndex: number,
    room: keyof RoomRequirements,
    value: number,
  ) => {
    const state = get();
    if (floorIndex < 0 || floorIndex >= state.floorCount) return;
    if (state.floorCount > 1 && room === "stairs") return;

    const currentFloor = state.floorRequirements[floorIndex];
    if (!currentFloor || currentFloor[room] === value) return;

    const updated = state.floorRequirements.map((floor, idx) =>
      idx === floorIndex ? { ...floor, [room]: value } : floor,
    );
    set({
      floorRequirements: updated,
      ...clearedPlans,
    });
  };

  const applyCopyFromPrevious = (floorIndex: number) => {
    const state = get();
    if (floorIndex <= 0 || floorIndex >= state.floorCount) return;
    const prev = state.floorRequirements[floorIndex - 1];
    if (!prev) return;
    const copied = enforceMultiFloorStairs({ ...prev }, state.floorCount);
    const updated = state.floorRequirements.map((floor, idx) =>
      idx === floorIndex ? copied : floor,
    );
    set({
      floorRequirements: updated,
      ...clearedPlans,
    });
  };

  const applyResetFloor = (floorIndex: number) => {
    const state = get();
    if (floorIndex < 0 || floorIndex >= state.floorCount) return;
    const fallback = createFallbackFloorDefaults(state.floorCount)[floorIndex]!;
    const targetDefault = state.suggestedDefaults[floorIndex] ?? fallback;
    const resetCounts = enforceMultiFloorStairs({ ...targetDefault }, state.floorCount);
    const updated = state.floorRequirements.map((floor, idx) =>
      idx === floorIndex ? resetCounts : floor,
    );
    set({
      floorRequirements: updated,
      ...clearedPlans,
    });
  };

  return {
    activeStep: 0,
    projectId: null,
    presets: DEFAULT_PRESETS,
    plot: DEFAULT_PLOT,
    setbacks: DEFAULT_SETBACKS,
    boundary: DEFAULT_BOUNDARY,
    plotLoading: false,
    plotError: null,

    floorCount: 1,
    activeFloorTab: 0,
    floorRequirements: [{ ...DEFAULT_REQUIREMENTS }],
    suggestedDefaults: [{ ...DEFAULT_REQUIREMENTS }],
    defaultsLoading: false,
    floorWarnings: [],

    requestedPlans: 10,
    ...clearedPlans,
    isGenerating: false,
    pendingPlanReset: null,

    setActiveStep: (activeStep) => set({ activeStep }),
    setActiveFloorTab: (index) =>
      set((state) => ({
        activeFloorTab: Math.max(0, Math.min(state.floorCount - 1, index)),
      })),
    setSelectedDetailFloorIndex: (index) =>
      set((state) => {
        const selected = state.plans.find((p) => p.id === state.selectedPlanId);
        const maxIdx = selected ? Math.max(0, selected.floors.length - 1) : state.floorCount - 1;
        return { selectedDetailFloorIndex: Math.max(0, Math.min(maxIdx, index)) };
      }),

    loadPresets: async () => {
      try {
        const presets = await fetchPlotPresets();
        if (presets.length > 0) {
          set({ presets });
        }
      } catch {
        // Keep default presets if backend is unreachable during initial mount
      }
    },

    setPlot: async (plot) => {
      const current = get();
      if (plot.width === current.plot.width && plot.depth === current.plot.depth) {
        set({ plotError: null });
        return;
      }

      const requestId = ++boundaryRequestSeq;
      set({ plotLoading: true, plotError: null });

      try {
        const boundary = await calculatePlotBoundary(plot, current.setbacks);
        if (requestId !== boundaryRequestSeq) return;
        set({
          plot,
          boundary,
          plotLoading: false,
          plotError: null,
          floorWarnings: [],
          pendingPlanReset: null,
          ...clearedPlans,
        });
      } catch (error) {
        if (requestId !== boundaryRequestSeq) return;
        const message =
          error instanceof Error
            ? error.message
            : "Could not validate plot dimensions with the server.";
        set({
          plotLoading: false,
          plotError: message,
        });
      }
    },

    setSetback: async (side, value) => {
      const current = get();
      if (value === current.setbacks[side]) return;

      const candidateSetbacks: Setbacks = { ...current.setbacks, [side]: value };
      const requestId = ++boundaryRequestSeq;
      set({ plotLoading: true, plotError: null });

      try {
        const boundary = await calculatePlotBoundary(current.plot, candidateSetbacks);
        if (requestId !== boundaryRequestSeq) return;
        set({
          setbacks: candidateSetbacks,
          boundary,
          plotLoading: false,
          plotError: null,
          floorWarnings: [],
          pendingPlanReset: null,
          ...clearedPlans,
        });
      } catch (error) {
        if (requestId !== boundaryRequestSeq) return;
        const message =
          error instanceof Error
            ? error.message
            : "Could not update setbacks with the server.";
        set({
          plotLoading: false,
          plotError: message,
        });
      }
    },

    setFloorCount: async (count) => {
      const state = get();
      if (count === state.floorCount) return;

      if (state.plans.length > 0 || state.usedPlanId !== null) {
        const label = count === 1 ? "Ground only" : `G+${count - 1}`;
        set({
          pendingPlanReset: {
            description: `Changing to ${label} (${count} ${count === 1 ? "floor" : "floors"}) will clear your generated blueprints.`,
            apply: () => applyFloorCountChange(count),
          },
        });
        return;
      }

      await applyFloorCountChange(count);
    },

    setFloorRequirement: (floorIndex, room, value) => {
      const state = get();
      if (floorIndex < 0 || floorIndex >= state.floorCount) return;
      if (state.floorCount > 1 && room === "stairs") return;
      const currentFloor = state.floorRequirements[floorIndex];
      if (!currentFloor || currentFloor[room] === value) return;

      if (state.plans.length > 0 || state.usedPlanId !== null) {
        const floorName = FLOOR_LABELS[floorIndex] ?? `Floor ${floorIndex + 1}`;
        set({
          pendingPlanReset: {
            description: `Changing room counts on ${floorName} floor will clear your generated blueprints.`,
            apply: () => applyFloorRequirement(floorIndex, room, value),
          },
        });
        return;
      }

      applyFloorRequirement(floorIndex, room, value);
    },

    copyFromPreviousFloor: (floorIndex) => {
      const state = get();
      if (floorIndex <= 0 || floorIndex >= state.floorCount) return;

      if (state.plans.length > 0 || state.usedPlanId !== null) {
        const prevName = FLOOR_LABELS[floorIndex - 1] ?? "previous";
        const currName = FLOOR_LABELS[floorIndex] ?? "current";
        set({
          pendingPlanReset: {
            description: `Copying rooms from ${prevName} to ${currName} will clear your generated blueprints.`,
            apply: () => applyCopyFromPrevious(floorIndex),
          },
        });
        return;
      }

      applyCopyFromPrevious(floorIndex);
    },

    resetFloor: (floorIndex) => {
      const state = get();
      if (floorIndex < 0 || floorIndex >= state.floorCount) return;

      if (state.plans.length > 0 || state.usedPlanId !== null) {
        const currName = FLOOR_LABELS[floorIndex] ?? "current";
        set({
          pendingPlanReset: {
            description: `Resetting ${currName} floor counts will clear your generated blueprints.`,
            apply: () => applyResetFloor(floorIndex),
          },
        });
        return;
      }

      applyResetFloor(floorIndex);
    },

    confirmPendingPlanReset: async () => {
      const pending = get().pendingPlanReset;
      set({ pendingPlanReset: null });
      if (pending) {
        await pending.apply();
      }
    },

    cancelPendingPlanReset: () => set({ pendingPlanReset: null }),

    setRequestedPlans: (requestedPlans) => set({ requestedPlans }),

    generatePlans: async () => {
      const { plot, setbacks, floorCount, floorRequirements, requestedPlans, projectId } = get();
      set({
        isGenerating: true,
        generationError: null,
        generationMessage: null,
        pendingPlanReset: null,
      });

      try {
        const result = await generateFloorPlansApi(
          plot,
          setbacks,
          floorCount,
          floorRequirements,
          requestedPlans,
        );
        const selectedPlanId = result.plans[0]?.id ?? null;

        set((state) => ({
          plans: result.plans,
          selectedPlanId,
          usedPlanId: null,
          usedPlan: null,
          selectedDetailFloorIndex: 0,
          isGenerating: false,
          generationError: null,
          generationMessage: result.message,
          floorWarnings: result.warnings.length > 0 ? result.warnings : state.floorWarnings,
        }));

        try {
          const groundCounts = floorRequirements[0] ?? DEFAULT_REQUIREMENTS;
          const saved = await saveProjectApi({
            id: projectId,
            plot: { width: plot.width, depth: plot.depth, setbacks },
            floor_count: floorCount,
            floors: floorRequirements.slice(0, floorCount),
            counts: groundCounts,
            generated_plan_ids: result.plans.map((p) => p.id),
            selected_plan_id: selectedPlanId,
          });
          set({ projectId: saved.id });
        } catch {
          // Non-fatal: blueprint generation already succeeded
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to generate floor plans from the backend.";
        set({
          ...clearedPlans,
          isGenerating: false,
          generationError: message,
        });
      }
    },

    selectPlan: (selectedPlanId) =>
      set({
        selectedPlanId,
        selectedDetailFloorIndex: 0,
      }),

    applySelectedPlan: async () => {
      const { selectedPlanId, projectId, plot, setbacks, floorCount, floorRequirements, plans } =
        get();
      if (!selectedPlanId) return;
      const chosen = plans.find((plan) => plan.id === selectedPlanId) ?? null;
      set({ usedPlanId: selectedPlanId, usedPlan: chosen });

      try {
        const groundCounts = floorRequirements[0] ?? DEFAULT_REQUIREMENTS;
        const saved = await saveProjectApi({
          id: projectId,
          plot: { width: plot.width, depth: plot.depth, setbacks },
          floor_count: floorCount,
          floors: floorRequirements.slice(0, floorCount),
          counts: groundCounts,
          generated_plan_ids: plans.map((p) => p.id),
          selected_plan_id: selectedPlanId,
          selected_plan: chosen,
        });
        set({ projectId: saved.id });
      } catch {
        // Non-fatal: selection remains active in local store
      }
    },
  };
});
