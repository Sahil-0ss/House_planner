export interface Plot {
  width: number;
  depth: number;
}

export interface Setbacks {
  front: number;
  back: number;
  left: number;
  right: number;
}

export interface RoomRequirements {
  bedrooms: number;
  bathrooms: number;
  hall: number;
  kitchen: number;
  balcony: number;
  stairs: number;
  study: number;
}

export type FloorCount = 1 | 2 | 3 | 4;

export const FLOOR_LABELS = ["Ground", "First", "Second", "Third"] as const;
export const FLOOR_SHORT_LABELS = ["G", "F1", "F2", "F3"] as const;
export const FLOOR_BADGES = ["Ground", "G+1", "G+2", "G+3"] as const;

export const FLOOR_OPTIONS: ReadonlyArray<{
  count: FloorCount;
  label: string;
  badge: string;
  note: string;
}> = [
  { count: 1, label: "Ground only", badge: "Ground", note: "1 story" },
  { count: 2, label: "G+1", badge: "G+1", note: "2 stories" },
  { count: 3, label: "G+2", badge: "G+2", note: "3 stories" },
  { count: 4, label: "G+3", badge: "G+3", note: "4 stories" },
];

export const DEFAULT_FLOOR_HEIGHT_FT = 9.5;

export type RoomType =
  | "bedroom"
  | "bathroom"
  | "hall"
  | "kitchen"
  | "balcony"
  | "stairs"
  | "study"
  | "passage";

export type ZoneType = "public" | "private" | "circulation";
export type WallOrientation = "horizontal" | "vertical";
export type EntrySide = "front" | "left" | "right" | "back";
export type SwingSide = "left" | "right";

export interface PlotPreset {
  width: number;
  depth: number;
  area: number;
  label: string;
  note: string;
}

export interface PlotPresetsResponse {
  presets: PlotPreset[];
}

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface PlotBoundaryResponse {
  plot: Rectangle;
  setbacks: Setbacks;
  buildable: Rectangle;
  plot_area: number;
  buildable_area: number;
  coverage_percentage: number;
}

export interface Room {
  id: string;
  type: RoomType;
  name: string;
  code: string;
  zone: ZoneType;
  x: number;
  y: number;
  w: number;
  h: number;
  parent: string | null;
}

export interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: WallOrientation;
}

export interface Door {
  id: string;
  room_a: string;
  room_b: string;
  wall_segment: WallSegment;
  width: number;
  swing_side: SwingSide;
  swing: 1 | -1;
  is_entry: boolean;
}

export interface WindowOpening {
  id: string;
  room_id: string;
  wall_segment: WallSegment;
  length: number;
}

export interface PlanEntry {
  room: string;
  side: EntrySide;
  x: number;
  y: number;
  width: number;
}

export interface StairCore {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FloorLevelPlan {
  floor_index: number;
  name: string;
  height_ft: number;
  built_up_area: number;
  counts: RoomRequirements;
  zoning: "horizontal" | "vertical";
  mirrored: boolean;
  passage_width: number;
  scale_factor: number;
  rooms: Room[];
  doors: Door[];
  windows: WindowOpening[];
  entry: PlanEntry | null;
}

export interface FloorPlan {
  id: string;
  seed: number;
  floor_count: number;
  badge: string;
  plot: Rectangle;
  setbacks: Setbacks;
  buildable: Rectangle;
  stair_core: StairCore | null;
  total_built_up_area: number;
  plumbing_alignment_score: number;
  warnings: string[];
  floors: FloorLevelPlan[];
}

export interface FloorDefaultsResponse {
  floor_count: FloorCount;
  floors: RoomRequirements[];
  warnings: string[];
  max_recommended_floors?: number;
}

export interface PlanGenerateResponse {
  plans: FloorPlan[];
  message: string;
  warnings: string[];
  seed: number;
  requested_count: number;
  generated_count: number;
}

export interface ProjectPayload {
  id?: string | null;
  name?: string;
  plot: {
    width: number;
    depth: number;
    setbacks: Setbacks;
  };
  floor_count: FloorCount;
  floors: RoomRequirements[];
  counts: RoomRequirements;
  generated_plan_ids: string[];
  selected_plan_id: string | null;
  selected_plan?: FloorPlan | null;
}

export interface ProjectResponse {
  id: string;
  name: string;
  plot: {
    width: number;
    depth: number;
    setbacks: Setbacks;
  };
  counts: RoomRequirements;
  generated_plan_ids: string[];
  selected_plan_id: string | null;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_PLOT: Plot = { width: 30, depth: 40 };
export const DEFAULT_SETBACKS: Setbacks = { front: 5, back: 3, left: 3, right: 3 };
export const DEFAULT_REQUIREMENTS: RoomRequirements = {
  bedrooms: 2,
  bathrooms: 2,
  hall: 1,
  kitchen: 1,
  balcony: 1,
  stairs: 1,
  study: 0,
};

export function createFallbackFloorDefaults(floorCount: FloorCount): RoomRequirements[] {
  const ground: RoomRequirements = {
    bedrooms: floorCount > 1 ? 1 : 2,
    bathrooms: floorCount > 1 ? 2 : 2,
    hall: 1,
    kitchen: 1,
    balcony: 1,
    stairs: floorCount > 1 ? 1 : 1,
    study: 0,
  };
  const upper: RoomRequirements = {
    bedrooms: 2,
    bathrooms: 2,
    hall: 1,
    kitchen: 0,
    balcony: 1,
    stairs: 1,
    study: 0,
  };
  return Array.from({ length: floorCount }, (_, index) =>
    index === 0 ? { ...ground } : { ...upper },
  );
}

export const DEFAULT_PRESETS: PlotPreset[] = [
  { width: 20, depth: 30, area: 600, label: "20 × 30 ft", note: "Compact beginnings" },
  { width: 20, depth: 40, area: 800, label: "20 × 40 ft", note: "A deeper footprint" },
  { width: 25, depth: 40, area: 1000, label: "25 × 40 ft", note: "Cozy & considered" },
  { width: 30, depth: 40, area: 1200, label: "30 × 40 ft", note: "Room to grow" },
  { width: 30, depth: 50, area: 1500, label: "30 × 50 ft", note: "Flexible family space" },
  { width: 40, depth: 60, area: 2400, label: "40 × 60 ft", note: "Space to dream" },
];

export const DEFAULT_BOUNDARY: PlotBoundaryResponse = {
  plot: { x: 0, y: 0, width: 30, depth: 40 },
  setbacks: DEFAULT_SETBACKS,
  buildable: { x: 3, y: 5, width: 24, depth: 32 },
  plot_area: 1200,
  buildable_area: 768,
  coverage_percentage: 64.0,
};

export const ROOM_LIMITS: Record<
  keyof RoomRequirements,
  { min: number; max: number; label: string }
> = {
  bedrooms: { min: 1, max: 6, label: "Bedrooms" },
  bathrooms: { min: 1, max: 6, label: "Bathrooms" },
  hall: { min: 0, max: 2, label: "Hall" },
  kitchen: { min: 1, max: 2, label: "Kitchen" },
  balcony: { min: 0, max: 3, label: "Balcony" },
  stairs: { min: 0, max: 1, label: "Stairs" },
  study: { min: 0, max: 2, label: "Study room" },
};

export function getFloorRoomLimits(
  floorIndex: number,
  floorCount: FloorCount,
): Record<keyof RoomRequirements, { min: number; max: number; label: string; locked?: boolean }> {
  const isGround = floorIndex === 0;
  return {
    bedrooms: { ...ROOM_LIMITS.bedrooms, min: isGround ? 1 : 0 },
    bathrooms: { ...ROOM_LIMITS.bathrooms, min: isGround ? 1 : 0 },
    hall: { ...ROOM_LIMITS.hall },
    kitchen: { ...ROOM_LIMITS.kitchen, min: isGround ? 1 : 0 },
    balcony: { ...ROOM_LIMITS.balcony },
    stairs: {
      ...ROOM_LIMITS.stairs,
      min: floorCount > 1 ? 1 : 0,
      max: 1,
      locked: floorCount > 1,
    },
    study: { ...ROOM_LIMITS.study },
  };
}

export function countRoomsInFloor(counts: RoomRequirements): number {
  return (
    counts.bedrooms +
    counts.bathrooms +
    counts.hall +
    counts.kitchen +
    counts.balcony +
    counts.stairs +
    counts.study
  );
}
