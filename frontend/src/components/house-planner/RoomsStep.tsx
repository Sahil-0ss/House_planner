import { lazy, Suspense, useState } from "react";
import {
  AlertTriangle,
  Bath,
  BedDouble,
  Building2,
  Check,
  CookingPot,
  Copy,
  DoorOpen,
  GalleryHorizontal,
  House,
  Info,
  Layers3,
  Loader2,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { usePlannerStore } from "@/store/planner";
import {
  countRoomsInFloor,
  FLOOR_LABELS,
  FLOOR_OPTIONS,
  FLOOR_SHORT_LABELS,
  getFloorRoomLimits,
  type FloorPlan,
  type RoomRequirements,
} from "@/types/planner";
import { Plan2D } from "./Plan2D";

const Plan3D = lazy(() => import("./Plan3D"));

const roomIcons = {
  bedrooms: BedDouble,
  bathrooms: Bath,
  hall: House,
  kitchen: CookingPot,
  balcony: GalleryHorizontal,
  stairs: Layers3,
  study: DoorOpen,
};

function RoomCounter({
  floorIndex,
  room,
}: {
  floorIndex: number;
  room: keyof RoomRequirements;
}) {
  const floorCount = usePlannerStore((state) => state.floorCount);
  const floorCounts = usePlannerStore((state) => state.floorRequirements[floorIndex]);
  const setFloorRequirement = usePlannerStore((state) => state.setFloorRequirement);

  if (!floorCounts) return null;
  const value = floorCounts[room];
  const config = getFloorRoomLimits(floorIndex, floorCount)[room];
  const Icon = roomIcons[room];
  const isLocked = Boolean(config.locked);

  return (
    <div className={`room-counter ${isLocked ? "locked" : ""}`}>
      <div className="room-counter-label">
        <Icon size={18} strokeWidth={1.5} />
        <span>
          {config.label}
          <small>
            {isLocked ? "Auto-aligned (1)" : `${config.min}–${config.max}`}
          </small>
        </span>
      </div>
      <div className="counter-controls">
        {isLocked ? (
          <span className="locked-pill" title="Stairs are added automatically on every floor">
            <Lock size={12} /> 1
          </span>
        ) : (
          <>
            <button
              type="button"
              aria-label={`Remove ${config.label.toLowerCase()} on ${FLOOR_LABELS[floorIndex]} floor`}
              disabled={value <= config.min}
              onClick={() =>
                setFloorRequirement(floorIndex, room, Math.max(config.min, value - 1))
              }
            >
              <Minus size={14} />
            </button>
            <output aria-label={`${FLOOR_LABELS[floorIndex]} ${config.label} count`}>
              {value}
            </output>
            <button
              type="button"
              aria-label={`Add ${config.label.toLowerCase()} on ${FLOOR_LABELS[floorIndex]} floor`}
              disabled={value >= config.max}
              onClick={() =>
                setFloorRequirement(floorIndex, room, Math.min(config.max, value + 1))
              }
            >
              <Plus size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function BlueprintCard({
  plan,
  index,
  selected,
  used,
  onSelect,
}: {
  plan: FloorPlan;
  index: number;
  selected: boolean;
  used: boolean;
  onSelect: () => void;
}) {
  const [previewFloor, setPreviewFloor] = useState(0);
  const safeFloorIndex = Math.min(previewFloor, Math.max(0, plan.floors.length - 1));

  return (
    <div className={`blueprint-card ${selected ? "selected" : ""}`}>
      <button
        type="button"
        className="blueprint-card-trigger"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`View blueprint ${index + 1}, ${plan.badge}, plumbing score ${plan.plumbing_alignment_score}%`}
      >
        <div className="blueprint-card-top">
          <span className="blueprint-number">{String(index + 1).padStart(2, "0")}</span>
          <span className="floor-count-badge">{plan.badge}</span>
        </div>
        <Plan2D plan={plan} floorIndex={safeFloorIndex} />
        <span className="blueprint-caption">
          Plan {index + 1}
          <small>
            Plumbing {plan.plumbing_alignment_score}% ·{" "}
            {Math.round(plan.total_built_up_area).toLocaleString()} sq ft
          </small>
        </span>
      </button>

      {plan.floors.length > 1 && (
        <div
          className="mini-floor-switcher"
          role="group"
          aria-label={`Preview floors for Plan ${index + 1}`}
        >
          {plan.floors.map((floor, fIdx) => (
            <button
              key={floor.floor_index}
              type="button"
              className={safeFloorIndex === fIdx ? "active" : ""}
              aria-pressed={safeFloorIndex === fIdx}
              aria-label={`Preview ${floor.name} floor on Plan ${index + 1}`}
              onClick={(event) => {
                event.stopPropagation();
                setPreviewFloor(fIdx);
              }}
            >
              {FLOOR_SHORT_LABELS[fIdx] ?? `F${fIdx}`}
            </button>
          ))}
        </div>
      )}

      {used && (
        <span className="used-badge">
          <Check size={11} /> In summary
        </span>
      )}
    </div>
  );
}

export function RoomsStep() {
  const boundary = usePlannerStore((state) => state.boundary);
  const floorCount = usePlannerStore((state) => state.floorCount);
  const activeFloorTab = usePlannerStore((state) => state.activeFloorTab);
  const floorRequirements = usePlannerStore((state) => state.floorRequirements);
  const defaultsLoading = usePlannerStore((state) => state.defaultsLoading);
  const floorWarnings = usePlannerStore((state) => state.floorWarnings);
  const requestedPlans = usePlannerStore((state) => state.requestedPlans);
  const plans = usePlannerStore((state) => state.plans);
  const selectedPlanId = usePlannerStore((state) => state.selectedPlanId);
  const usedPlanId = usePlannerStore((state) => state.usedPlanId);
  const selectedDetailFloorIndex = usePlannerStore((state) => state.selectedDetailFloorIndex);
  const isGenerating = usePlannerStore((state) => state.isGenerating);
  const generationError = usePlannerStore((state) => state.generationError);
  const generationMessage = usePlannerStore((state) => state.generationMessage);
  const pendingPlanReset = usePlannerStore((state) => state.pendingPlanReset);

  const setFloorCount = usePlannerStore((state) => state.setFloorCount);
  const setActiveFloorTab = usePlannerStore((state) => state.setActiveFloorTab);
  const setSelectedDetailFloorIndex = usePlannerStore(
    (state) => state.setSelectedDetailFloorIndex,
  );
  const copyFromPreviousFloor = usePlannerStore((state) => state.copyFromPreviousFloor);
  const resetFloor = usePlannerStore((state) => state.resetFloor);
  const confirmPendingPlanReset = usePlannerStore((state) => state.confirmPendingPlanReset);
  const cancelPendingPlanReset = usePlannerStore((state) => state.cancelPendingPlanReset);
  const setRequestedPlans = usePlannerStore((state) => state.setRequestedPlans);
  const generatePlans = usePlannerStore((state) => state.generatePlans);
  const selectPlan = usePlannerStore((state) => state.selectPlan);
  const applySelectedPlan = usePlannerStore((state) => state.applySelectedPlan);

  const activeFloors = floorRequirements.slice(0, floorCount);
  const roomsPerFloor = activeFloors.map((counts) => countRoomsInFloor(counts));
  const totalRooms = roomsPerFloor.reduce((sum, count) => sum + count, 0);
  const estimatedBuiltUpArea = Math.round(boundary.buildable_area * floorCount);
  const isSmallPlot = boundary.buildable_area < 450;

  const selectedPlan = plans.find((plan) => plan.id === selectedPlanId);
  const activeDetailFloor = selectedPlan
    ? (selectedPlan.floors[selectedDetailFloorIndex] ?? selectedPlan.floors[0])
    : undefined;

  return (
    <div className="rooms-step">
      <section className="floor-selector-section" aria-labelledby="floor-count-title">
        <div className="field-heading">
          <h3 id="floor-count-title">Number of floors</h3>
          <span className="unit-badge">
            {defaultsLoading ? (
              <>
                <Loader2 size={12} className="animate-spin inline mr-1" /> Loading floor defaults…
              </>
            ) : (
              "1 to 4 floors"
            )}
          </span>
        </div>

        <div className="floor-options" role="group" aria-label="Select number of floors">
          {FLOOR_OPTIONS.map((option) => {
            const selected = floorCount === option.count;
            return (
              <button
                key={option.count}
                type="button"
                className={`floor-option ${selected ? "selected" : ""}`}
                aria-pressed={selected}
                onClick={() => void setFloorCount(option.count)}
              >
                <span className="floor-option-icon" aria-hidden="true">
                  <Building2 size={16} strokeWidth={1.6} />
                </span>
                <strong>{option.label}</strong>
                <span>{option.note}</span>
                {selected && (
                  <span className="selection-check">
                    <Check size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {floorCount > 1 && (
          <p className="floor-info-note" role="status">
            <Layers3 size={15} />
            <span>
              Stairs are added automatically and aligned vertically across all {floorCount} floors.
            </span>
          </p>
        )}

        {(floorWarnings.length > 0 || (isSmallPlot && floorCount > 1)) && (
          <div className="floor-warning-note" role="status">
            <AlertTriangle size={15} />
            <div>
              {floorWarnings.length > 0 ? (
                floorWarnings.map((warning, idx) => <p key={idx}>{warning}</p>)
              ) : (
                <p>
                  Compact buildable footprint ({Math.round(boundary.buildable_area)} sq ft/floor).
                  Keeping fewer rooms per floor improves stair and plumbing alignment.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="room-configuration" aria-labelledby="room-config-title">
        <div className="field-heading">
          <h3 id="room-config-title">Make room for your life</h3>
          <span className="unit-badge">
            {plans.length > 0 ? "Edits confirm before clearing plans" : "Per-floor room counts"}
          </span>
        </div>

        <div className="floor-tabs-bar">
          <div className="floor-tabs-scroll" role="tablist" aria-label="Configure rooms by floor">
            {activeFloors.map((counts, idx) => {
              const isSelected = activeFloorTab === idx;
              return (
                <button
                  key={FLOOR_LABELS[idx]}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`floor-tab ${isSelected ? "active" : ""}`}
                  onClick={() => setActiveFloorTab(idx)}
                >
                  <span>{FLOOR_LABELS[idx]}</span>
                  <small>{countRoomsInFloor(counts)}</small>
                </button>
              );
            })}
          </div>
          <div className="floor-tab-actions">
            <button
              type="button"
              className="button-subtle"
              disabled={activeFloorTab === 0}
              onClick={() => copyFromPreviousFloor(activeFloorTab)}
            >
              <Copy size={13} /> Copy from previous floor
            </button>
            <button
              type="button"
              className="button-subtle"
              onClick={() => resetFloor(activeFloorTab)}
            >
              <RotateCcw size={13} /> Reset floor
            </button>
          </div>
        </div>

        <div
          className="room-counter-grid"
          role="tabpanel"
          aria-label={`${FLOOR_LABELS[activeFloorTab]} floor rooms`}
        >
          {(Object.keys(floorRequirements[activeFloorTab] ?? {}) as Array<keyof RoomRequirements>).map(
            (room) => (
              <RoomCounter key={`${activeFloorTab}-${room}`} floorIndex={activeFloorTab} room={room} />
            ),
          )}
        </div>

        <div className="live-rooms-summary" aria-label="Live floor and area summary">
          <div>
            <span>Rooms per floor</span>
            <strong>
              {roomsPerFloor
                .map((count, idx) => `${FLOOR_SHORT_LABELS[idx]}: ${count}`)
                .join(" · ")}
            </strong>
          </div>
          <div>
            <span>Total rooms</span>
            <strong>{totalRooms} rooms</strong>
          </div>
          <div>
            <span>Est. built-up area</span>
            <strong>{estimatedBuiltUpArea.toLocaleString()} sq ft</strong>
          </div>
        </div>

        {pendingPlanReset && (
          <div
            className="plan-reset-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-confirm-title"
          >
            <div>
              <strong id="reset-confirm-title">Clear generated blueprints?</strong>
              <p>{pendingPlanReset.description}</p>
            </div>
            <div className="plan-reset-actions">
              <button
                type="button"
                className="button button-outline"
                onClick={cancelPendingPlanReset}
              >
                Keep current plans
              </button>
              <button
                type="button"
                className="button"
                onClick={() => void confirmPendingPlanReset()}
              >
                Clear plans & apply
              </button>
            </div>
          </div>
        )}

        <div className="plan-count-control">
          <label htmlFor="plan-count">
            Number of blueprints <span>10–30 unique options</span>
          </label>
          <div>
            <input
              id="plan-count"
              type="range"
              min={10}
              max={30}
              value={requestedPlans}
              onChange={(event) => setRequestedPlans(Number(event.target.value))}
            />
            <output htmlFor="plan-count">{requestedPlans}</output>
          </div>
        </div>

        <button
          type="button"
          className="button generate-button"
          onClick={() => void generatePlans()}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <>
              <Loader2 size={17} className="animate-spin" /> Generating floor plans…
            </>
          ) : (
            <>
              <Sparkles size={17} /> Generate floor plans
            </>
          )}
        </button>

        {generationError && (
          <p className="generation-message empty" role="alert">
            {generationError}
          </p>
        )}
        {!generationError && generationMessage && (
          <p className={`generation-message ${plans.length ? "success" : "empty"}`} role="status">
            {generationMessage}
          </p>
        )}
      </section>

      {isGenerating && (
        <div className="blueprint-empty drafting-grid" role="status" aria-live="polite">
          <Loader2 size={27} strokeWidth={1.5} className="animate-spin" />
          <h3>Drafting your floor plans…</h3>
          <p>
            Aligning stair cores, plumbing stacks, rooms, doors, and windows across {floorCount}{" "}
            {floorCount === 1 ? "floor" : "floors"}.
          </p>
        </div>
      )}

      {!isGenerating && plans.length > 0 && (
        <section className="blueprint-results" aria-labelledby="blueprint-results-title">
          <div className="results-heading">
            <div>
              <span className="eyebrow">YOUR BLUEPRINT COLLECTION</span>
              <h3 id="blueprint-results-title">{plans.length} ways to make it home.</h3>
            </div>
            <span>
              {floorCount === 1 ? "Ground only" : `G+${floorCount - 1}`} · sorted by best plumbing
              alignment
            </span>
          </div>

          <div className="blueprint-grid">
            {plans.map((plan, index) => (
              <BlueprintCard
                key={plan.id}
                plan={plan}
                index={index}
                selected={selectedPlanId === plan.id}
                used={usedPlanId === plan.id}
                onSelect={() => selectPlan(plan.id)}
              />
            ))}
          </div>

          {selectedPlan && activeDetailFloor && (
            <section className="plan-detail" aria-labelledby="plan-detail-title">
              <div className="plan-detail-heading">
                <div>
                  <span className="eyebrow">
                    SELECTED BLUEPRINT · {selectedPlan.badge.toUpperCase()}
                  </span>
                  <h3 id="plan-detail-title">
                    Plan {plans.findIndex((plan) => plan.id === selectedPlan.id) + 1}, in detail.
                  </h3>
                  <p>
                    {Math.round(selectedPlan.total_built_up_area).toLocaleString()} sq ft total
                    built-up · Plumbing alignment {selectedPlan.plumbing_alignment_score}% ·{" "}
                    {activeDetailFloor.passage_width.toFixed(1)} ft passage
                    {selectedPlan.stair_core ? " · Aligned stair core" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="button"
                  onClick={() => void applySelectedPlan()}
                  disabled={usedPlanId === selectedPlan.id}
                >
                  {usedPlanId === selectedPlan.id ? <Check size={16} /> : null}
                  {usedPlanId === selectedPlan.id ? "Added to summary" : "Use this plan"}
                </button>
              </div>

              {selectedPlan.warnings.length > 0 && (
                <div className="floor-warning-note detail-warnings" role="status">
                  <Info size={15} />
                  <div>
                    {selectedPlan.warnings.map((warning, idx) => (
                      <p key={idx}>{warning}</p>
                    ))}
                  </div>
                </div>
              )}

              {selectedPlan.floors.length > 1 && (
                <div
                  className="floor-tabs-scroll detail-floor-tabs"
                  role="tablist"
                  aria-label="Inspect floors in 2D and 3D"
                >
                  {selectedPlan.floors.map((floor, fIdx) => {
                    const isActive = selectedDetailFloorIndex === fIdx;
                    return (
                      <button
                        key={floor.floor_index}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`floor-tab ${isActive ? "active" : ""}`}
                        onClick={() => setSelectedDetailFloorIndex(fIdx)}
                      >
                        <span>{floor.name}</span>
                        <small>{countRoomsInFloor(floor.counts)} rooms</small>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="plan-detail-grid">
                <div className="detail-2d">
                  <div className="detail-label">
                    2D {activeDetailFloor.name.toUpperCase()} FLOOR PLAN{" "}
                    <span>Room dimensions in feet</span>
                  </div>
                  <Plan2D
                    plan={selectedPlan}
                    floorIndex={selectedDetailFloorIndex}
                    detailed
                    highlightSelected={selectedPlan.floors.length > 1}
                  />
                </div>
                <Suspense fallback={<div className="model-loading">Preparing your 3D model…</div>}>
                  <Plan3D plan={selectedPlan} selectedFloorIndex={selectedDetailFloorIndex} />
                </Suspense>
              </div>
            </section>
          )}
        </section>
      )}

      {!isGenerating && !plans.length && !generationMessage && !generationError && (
        <div className="blueprint-empty drafting-grid">
          <Layers3 size={27} strokeWidth={1.3} />
          <h3>Your blueprints start here.</h3>
          <p>
            Choose how many floors you want, set room counts per floor, then generate fully
            connected blueprints.
          </p>
        </div>
      )}
    </div>
  );
}
