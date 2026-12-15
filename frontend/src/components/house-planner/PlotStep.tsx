import { useEffect, useState } from "react";
import { Check, Info, Loader2, Settings2 } from "lucide-react";
import { usePlannerStore } from "@/store/planner";
import type { Setbacks } from "@/types/planner";

function PlotDrawing() {
  const boundary = usePlannerStore((state) => state.boundary);
  const { plot, setbacks, buildable } = boundary;
  const scale = Math.min(280 / plot.width, 190 / plot.depth);
  const width = plot.width * scale;
  const depth = plot.depth * scale;
  const x = 45;
  const y = 35;
  return (
    <svg
      className="plot-drawing"
      viewBox="0 0 390 285"
      role="img"
      aria-label={`${plot.width} by ${plot.depth} foot plot with buildable area after setbacks`}
    >
      <text x={x + width / 2} y={18} textAnchor="middle" className="plot-svg-label">
        FRONT · ROAD SIDE
      </text>
      <rect x={x} y={y} width={width} height={depth} className="plot-boundary-shape" />
      <rect
        x={x + setbacks.left * scale}
        y={y + setbacks.front * scale}
        width={buildable.width * scale}
        height={buildable.depth * scale}
        className="buildable-shape"
      />
      <text x={x + width / 2} y={y + depth / 2 - 4} textAnchor="middle" className="buildable-title">
        BUILDABLE AREA
      </text>
      <text x={x + width / 2} y={y + depth / 2 + 14} textAnchor="middle" className="buildable-size">
        {buildable.width.toFixed(1)} × {buildable.depth.toFixed(1)} ft
      </text>
      <text x={x + width / 2} y={y + depth + 23} textAnchor="middle" className="plot-svg-label">
        PLOT · {plot.width} × {plot.depth} ft
      </text>
      <path d={`M ${x + width + 22} ${y + 18} v -14 m -4 5 l 4 -5 l 4 5`} className="plot-north" />
      <text x={x + width + 22} y={y + 31} textAnchor="middle" className="plot-svg-label">
        N
      </text>
    </svg>
  );
}

function SetbackField({ side, label }: { side: keyof Setbacks; label: string }) {
  const value = usePlannerStore((state) => state.setbacks[side]);
  const setSetback = usePlannerStore((state) => state.setSetback);
  const [text, setText] = useState(String(value));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(String(value));
    setInvalid(false);
  }, [value]);

  return (
    <label className="setback-field">
      {label}
      <span>
        <input
          aria-label={`${label} setback`}
          type="number"
          min={0}
          max={25}
          step={0.5}
          value={text}
          aria-invalid={invalid}
          onChange={(event) => {
            const nextText = event.target.value;
            setText(nextText);
            const next = Number(nextText);
            const isFinitePositive = nextText !== "" && Number.isFinite(next) && next >= 0;
            setInvalid(!isFinitePositive);
            if (isFinitePositive) {
              void setSetback(side, next);
            }
          }}
        />
        ft
      </span>
    </label>
  );
}

export function PlotStep() {
  const presets = usePlannerStore((state) => state.presets);
  const plot = usePlannerStore((state) => state.plot);
  const setbacks = usePlannerStore((state) => state.setbacks);
  const boundary = usePlannerStore((state) => state.boundary);
  const plotLoading = usePlannerStore((state) => state.plotLoading);
  const plotError = usePlannerStore((state) => state.plotError);
  const loadPresets = usePlannerStore((state) => state.loadPresets);
  const setPlot = usePlannerStore((state) => state.setPlot);

  const [widthText, setWidthText] = useState(String(plot.width));
  const [depthText, setDepthText] = useState(String(plot.depth));
  const [errors, setErrors] = useState({ width: "", depth: "" });

  useEffect(() => {
    void loadPresets();
  }, [loadPresets]);

  useEffect(() => {
    setWidthText(String(plot.width));
    setDepthText(String(plot.depth));
  }, [plot]);

  function updateDimension(kind: "width" | "depth", text: string) {
    const value = Number(text);
    const min = kind === "width" ? 20 : 25;
    const max = kind === "width" ? 80 : 100;
    const error = !text || value < min || value > max ? `Enter ${min}–${max} ft.` : "";
    if (kind === "width") setWidthText(text);
    else setDepthText(text);
    setErrors((current) => ({ ...current, [kind]: error }));
    const other = kind === "width" ? Number(depthText) : Number(widthText);
    const otherValid = kind === "width" ? other >= 25 && other <= 100 : other >= 20 && other <= 80;
    if (!error && otherValid) {
      void setPlot(
        kind === "width" ? { width: value, depth: other } : { width: other, depth: value },
      );
    }
  }

  return (
    <div className="plot-step">
      <div className="field-heading">
        <h3>Choose a plot size</h3>
        <span className="unit-badge">
          {plotLoading ? (
            <>
              <Loader2 size={12} className="animate-spin inline mr-1" /> Updating boundary…
            </>
          ) : (
            "Feet · sq ft"
          )}
        </span>
      </div>
      <div className="plot-options">
        {presets.map((preset) => {
          const selected = plot.width === preset.width && plot.depth === preset.depth;
          return (
            <button
              className={`plot-option ${selected ? "selected" : ""}`}
              key={`${preset.width}-${preset.depth}`}
              onClick={() => {
                setErrors({ width: "", depth: "" });
                void setPlot({ width: preset.width, depth: preset.depth });
              }}
              aria-pressed={selected}
            >
              <span className="plot-outline" style={{ aspectRatio: preset.width / preset.depth }} />
              <strong>
                {preset.width} × {preset.depth} ft
              </strong>
              <span>{preset.note}</span>
              {selected && (
                <span className="selection-check">
                  <Check size={12} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {plotError && (
        <p className="generation-message empty" role="alert">
          {plotError}
        </p>
      )}
      <div className="custom-label">
        <span /> or make it your own <span />
      </div>
      <div className="dimension-inputs">
        <label>
          Plot width
          <div>
            <input
              type="number"
              min={20}
              max={80}
              value={widthText}
              aria-label="Plot width"
              aria-invalid={Boolean(errors.width)}
              onChange={(event) => updateDimension("width", event.target.value)}
            />
            <span>ft</span>
          </div>
          {errors.width && <small className="field-error">{errors.width}</small>}
        </label>
        <label>
          Plot depth
          <div>
            <input
              type="number"
              min={25}
              max={100}
              value={depthText}
              aria-label="Plot depth"
              aria-invalid={Boolean(errors.depth)}
              onChange={(event) => updateDimension("depth", event.target.value)}
            />
            <span>ft</span>
          </div>
          {errors.depth && <small className="field-error">{errors.depth}</small>}
        </label>
      </div>
      <details className="setback-panel">
        <summary>
          <Settings2 size={15} /> Boundary setbacks{" "}
          <span>
            Front {setbacks.front} ft · sides {setbacks.left} ft
          </span>
        </summary>
        <div className="setback-grid">
          <SetbackField side="front" label="Front" />
          <SetbackField side="back" label="Back" />
          <SetbackField side="left" label="Left" />
          <SetbackField side="right" label="Right" />
        </div>
      </details>
      <div className="plot-workspace">
        <div className="boundary-preview drafting-grid">
          <PlotDrawing />
        </div>
        <div className="area-stats" aria-label="Plot area calculations">
          <div>
            <span>Plot area</span>
            <strong>{boundary.plot_area.toLocaleString()} sq ft</strong>
          </div>
          <div>
            <span>Buildable area</span>
            <strong>{boundary.buildable_area.toLocaleString()} sq ft</strong>
          </div>
          <div>
            <span>Coverage</span>
            <strong>{boundary.coverage_percentage.toFixed(1)}%</strong>
          </div>
        </div>
      </div>
      <p className="preview-help">
        <Info size={15} /> Dashed line: plot boundary. Solid line: buildable area after your
        setbacks. Changing the plot clears generated blueprints.
      </p>
    </div>
  );
}
