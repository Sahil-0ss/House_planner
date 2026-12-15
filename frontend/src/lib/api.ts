import {
  createFallbackFloorDefaults,
  DEFAULT_FLOOR_HEIGHT_FT,
  FLOOR_BADGES,
  FLOOR_LABELS,
  type FloorCount,
  type FloorDefaultsResponse,
  type FloorLevelPlan,
  type FloorPlan,
  type PlanGenerateResponse,
  type Plot,
  type PlotBoundaryResponse,
  type PlotPreset,
  type PlotPresetsResponse,
  type ProjectPayload,
  type ProjectResponse,
  type RoomRequirements,
  type Setbacks,
  type StairCore,
} from "@/types/planner";

export const API_BASE_URL =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined)?.replace(/\/$/, "") ||
  "http://localhost:8000";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
      message?: string;
    };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail.map((item) => item.msg || "Invalid input value.").join(" ");
    }
    if (typeof data.message === "string") return data.message;
  } catch {
    // Ignore JSON parse failures and fall back to status text
  }
  return response.statusText || `Request failed (${response.status})`;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch {
    throw new ApiError(
      "Could not reach the House Planner backend server. Make sure the FastAPI server is running.",
      0,
    );
  }

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

function normalizeCounts(raw: Partial<RoomRequirements> | undefined, floorCount: FloorCount): RoomRequirements {
  return {
    bedrooms: typeof raw?.bedrooms === "number" ? raw.bedrooms : 1,
    bathrooms: typeof raw?.bathrooms === "number" ? raw.bathrooms : 1,
    hall: typeof raw?.hall === "number" ? raw.hall : 1,
    kitchen: typeof raw?.kitchen === "number" ? raw.kitchen : 0,
    balcony: typeof raw?.balcony === "number" ? raw.balcony : 0,
    stairs: floorCount > 1 ? 1 : typeof raw?.stairs === "number" ? raw.stairs : 0,
    study: typeof raw?.study === "number" ? raw.study : 0,
  };
}

function normalizePlumbingScore(score: unknown): number {
  if (typeof score !== "number" || !Number.isFinite(score)) return 100;
  if (score >= 0 && score <= 1) return Math.round(score * 100);
  return Math.round(Math.max(0, Math.min(100, score)));
}

function deriveStairCore(floors: FloorLevelPlan[]): StairCore | null {
  for (const floor of floors) {
    const stairsRoom = floor.rooms.find((room) => room.type === "stairs");
    if (stairsRoom) {
      return { x: stairsRoom.x, y: stairsRoom.y, w: stairsRoom.w, h: stairsRoom.h };
    }
  }
  return null;
}

type RawPlanLike = Partial<FloorPlan> & {
  id: string;
  seed: number;
  plot: FloorPlan["plot"];
  setbacks: Setbacks;
  buildable: FloorPlan["buildable"];
  counts?: RoomRequirements;
  zoning?: "horizontal" | "vertical";
  mirrored?: boolean;
  passage_width?: number;
  scale_factor?: number;
  rooms?: FloorLevelPlan["rooms"];
  doors?: FloorLevelPlan["doors"];
  windows?: FloorLevelPlan["windows"];
  entry?: FloorLevelPlan["entry"];
};

export function normalizePlan(raw: RawPlanLike): FloorPlan {
  const buildableArea = raw.buildable.width * raw.buildable.depth;
  const rawFloors = Array.isArray(raw.floors) && raw.floors.length > 0 ? raw.floors : null;

  const floors: FloorLevelPlan[] = rawFloors
    ? rawFloors.map((floor, idx) => ({
        floor_index: typeof floor.floor_index === "number" ? floor.floor_index : idx,
        name: floor.name || FLOOR_LABELS[idx] || `Floor ${idx + 1}`,
        height_ft: typeof floor.height_ft === "number" ? floor.height_ft : DEFAULT_FLOOR_HEIGHT_FT,
        built_up_area:
          typeof floor.built_up_area === "number"
            ? floor.built_up_area
            : Math.round(buildableArea * 100) / 100,
        counts: normalizeCounts(
          floor.counts ?? raw.counts,
          Math.min(4, Math.max(1, rawFloors.length)) as FloorCount,
        ),
        zoning: floor.zoning ?? raw.zoning ?? "horizontal",
        mirrored: Boolean(floor.mirrored ?? raw.mirrored),
        passage_width: typeof floor.passage_width === "number" ? floor.passage_width : 3.5,
        scale_factor: typeof floor.scale_factor === "number" ? floor.scale_factor : 1.0,
        rooms: floor.rooms ?? [],
        doors: floor.doors ?? [],
        windows: floor.windows ?? [],
        entry: idx === 0 ? (floor.entry ?? raw.entry ?? null) : null,
      }))
    : [
        {
          floor_index: 0,
          name: FLOOR_LABELS[0],
          height_ft: DEFAULT_FLOOR_HEIGHT_FT,
          built_up_area: Math.round(buildableArea * 100) / 100,
          counts: normalizeCounts(raw.counts, 1),
          zoning: raw.zoning ?? "horizontal",
          mirrored: Boolean(raw.mirrored),
          passage_width: raw.passage_width ?? 3.5,
          scale_factor: raw.scale_factor ?? 1.0,
          rooms: raw.rooms ?? [],
          doors: raw.doors ?? [],
          windows: raw.windows ?? [],
          entry: raw.entry ?? null,
        },
      ];

  const floorCount = Math.min(4, Math.max(1, floors.length));
  const stairCore = raw.stair_core ?? deriveStairCore(floors);
  const totalBuiltUpArea =
    typeof raw.total_built_up_area === "number"
      ? raw.total_built_up_area
      : Math.round(floors.reduce((sum, f) => sum + f.built_up_area, 0) * 100) / 100;

  return {
    id: raw.id,
    seed: raw.seed,
    floor_count: floorCount,
    badge: raw.badge || FLOOR_BADGES[floorCount - 1] || `G+${floorCount - 1}`,
    plot: raw.plot,
    setbacks: raw.setbacks,
    buildable: raw.buildable,
    stair_core: stairCore,
    total_built_up_area: totalBuiltUpArea,
    plumbing_alignment_score: normalizePlumbingScore(raw.plumbing_alignment_score),
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    floors,
  };
}

export async function fetchPlotPresets(): Promise<PlotPreset[]> {
  const data = await apiRequest<PlotPresetsResponse>("/api/plot/presets");
  return data.presets;
}

export async function calculatePlotBoundary(
  plot: Plot,
  setbacks: Setbacks,
): Promise<PlotBoundaryResponse> {
  return apiRequest<PlotBoundaryResponse>("/api/plot/boundary", {
    method: "POST",
    body: JSON.stringify({
      width: plot.width,
      depth: plot.depth,
      setbacks,
    }),
  });
}

export async function fetchFloorDefaults(
  floorCount: FloorCount,
  plot: Plot,
): Promise<FloorDefaultsResponse> {
  const params = new URLSearchParams({
    floors: String(floorCount),
    width: String(plot.width),
    depth: String(plot.depth),
  });
  const data = await apiRequest<{
    floor_count?: number;
    floors?: Array<Partial<RoomRequirements>>;
    defaults?: Array<Partial<RoomRequirements>>;
    warnings?: string[];
    max_recommended_floors?: number;
  }>(`/api/floors/defaults?${params.toString()}`);

  const rawList = data.floors ?? data.defaults;
  const fallback = createFallbackFloorDefaults(floorCount);
  const floors: RoomRequirements[] = Array.from({ length: floorCount }, (_, idx) => {
    const rawFloor = Array.isArray(rawList) ? rawList[idx] : undefined;
    return rawFloor ? normalizeCounts(rawFloor, floorCount) : fallback[idx]!;
  });

  return {
    floor_count: floorCount,
    floors,
    warnings: Array.isArray(data.warnings) ? data.warnings : [],
    ...(data.max_recommended_floors === undefined
      ? {}
      : { max_recommended_floors: data.max_recommended_floors }),
  };
}

export async function generateFloorPlansApi(
  plot: Plot,
  setbacks: Setbacks,
  floorCount: FloorCount,
  floorCounts: RoomRequirements[],
  planCount: number,
  seed?: number,
): Promise<PlanGenerateResponse> {
  const activeFloors = floorCounts.slice(0, floorCount).map((counts, index) => ({
    floor_index: index,
    name: FLOOR_LABELS[index],
    ...counts,
    stairs: floorCount > 1 ? 1 : counts.stairs,
  }));

  const raw = await apiRequest<{
    plans: RawPlanLike[];
    message: string;
    warnings?: string[];
    seed: number;
    requested_count: number;
    generated_count: number;
  }>("/api/plans/generate", {
    method: "POST",
    body: JSON.stringify({
      plot: {
        width: plot.width,
        depth: plot.depth,
        setbacks,
      },
      floor_count: floorCount,
      floors: activeFloors,
      counts: activeFloors[0],
      plan_count: planCount,
      ...(seed !== undefined ? { seed } : {}),
    }),
  });

  const normalizedPlans = raw.plans
    .map(normalizePlan)
    .sort((a, b) => b.plumbing_alignment_score - a.plumbing_alignment_score);

  return {
    plans: normalizedPlans,
    message: raw.message,
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    seed: raw.seed,
    requested_count: raw.requested_count,
    generated_count: normalizedPlans.length,
  };
}

export async function fetchPlanById(planId: string): Promise<FloorPlan> {
  const raw = await apiRequest<RawPlanLike>(`/api/plans/${encodeURIComponent(planId)}`);
  return normalizePlan(raw);
}

export async function saveProjectApi(payload: ProjectPayload): Promise<ProjectResponse> {
  return apiRequest<ProjectResponse>("/api/projects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loadProjectApi(projectId: string): Promise<ProjectResponse> {
  return apiRequest<ProjectResponse>(`/api/projects/${encodeURIComponent(projectId)}`);
}
