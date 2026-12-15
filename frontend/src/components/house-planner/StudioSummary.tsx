import { House, Layers3, Sparkles } from "lucide-react";
import { usePlannerStore } from "@/store/planner";
import { countRoomsInFloor, FLOOR_BADGES, FLOOR_SHORT_LABELS } from "@/types/planner";
import { Plan2D } from "./Plan2D";
import cutaway from "@/assets/home-cutaway.asset.json";

export function StudioSummary() {
  const plot = usePlannerStore((state) => state.plot);
  const boundary = usePlannerStore((state) => state.boundary);
  const floorCount = usePlannerStore((state) => state.floorCount);
  const floorRequirements = usePlannerStore((state) => state.floorRequirements);
  const plans = usePlannerStore((state) => state.plans);
  const usedPlanId = usePlannerStore((state) => state.usedPlanId);
  const usedPlan = usePlannerStore((state) => state.usedPlan);
  const projectId = usePlannerStore((state) => state.projectId);

  const buildable = boundary.buildable;
  const activeFloors = floorRequirements.slice(0, floorCount);
  const roomsPerFloorSummary = usedPlan
    ? usedPlan.floors
        .map(
          (floor, idx) =>
            `${FLOOR_SHORT_LABELS[idx] ?? `F${idx}`}: ${countRoomsInFloor(floor.counts)}`,
        )
        .join(" · ")
    : activeFloors
        .map((counts, idx) => `${FLOOR_SHORT_LABELS[idx] ?? `F${idx}`}: ${countRoomsInFloor(counts)}`)
        .join(" · ");

  const builtUpArea = usedPlan
    ? Math.round(usedPlan.total_built_up_area)
    : Math.round(boundary.buildable_area * floorCount);

  const floorLabel = usedPlan
    ? usedPlan.badge
    : `${FLOOR_BADGES[floorCount - 1]} (${floorCount} ${floorCount === 1 ? "floor" : "floors"})`;

  return (
    <aside className="summary">
      <div className="summary-title">
        <House size={21} strokeWidth={1.4} />
        <h3>Your home at a glance</h3>
      </div>
      <p>A little summary of your big idea.</p>
      <div className="summary-image">
        {usedPlan ? (
          <Plan2D plan={usedPlan} floorIndex={0} />
        ) : (
          <img
            src={cutaway.url}
            alt="Sample home for your design summary"
            width={1472}
            height={1104}
          />
        )}
      </div>
      <span className="summary-project">MY FIRST HOME</span>
      <div className="summary-row">
        <span>Plot size</span>
        <strong>
          {plot.width} × {plot.depth} ft
        </strong>
      </div>
      <div className="summary-row">
        <span>Buildable area</span>
        <strong>
          {buildable.width.toFixed(1)} × {buildable.depth.toFixed(1)} ft
        </strong>
      </div>
      <div className="summary-row">
        <span>Floors</span>
        <strong>{floorLabel}</strong>
      </div>
      <div className="summary-row">
        <span>Rooms per floor</span>
        <strong>{roomsPerFloorSummary}</strong>
      </div>
      <div className="summary-row">
        <span>Total built-up area</span>
        <strong>{builtUpArea.toLocaleString()} sq ft</strong>
      </div>
      <div className="summary-row">
        <span>Blueprint</span>
        <strong>
          {usedPlan
            ? `Plan ${plans.findIndex((plan) => plan.id === usedPlan.id) + 1} (${usedPlan.badge})`
            : "Not chosen yet"}
        </strong>
      </div>
      <div className="summary-row">
        <span>Interior style</span>
        <strong>Later step</strong>
      </div>
      <div className="summary-row">
        <span>Colour palette</span>
        <strong>Later step</strong>
      </div>
      <div className="summary-note">
        <Sparkles size={18} />
        <p>
          {usedPlan
            ? "This multi-floor blueprint is saved in your session and ready for your next design steps."
            : "Generate a floor plan and choose “Use this plan” to see it here."}
        </p>
      </div>
      <div className="summary-disclaimer">
        <Layers3 size={15} />
        <span>
          {projectId
            ? "Saved to project workspace."
            : "Generate or select a plan to save to your project."}
        </span>
      </div>
    </aside>
  );
}
