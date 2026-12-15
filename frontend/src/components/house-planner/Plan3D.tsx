import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Layers, Rotate3D } from "lucide-react";
import {
  DEFAULT_FLOOR_HEIGHT_FT,
  FLOOR_LABELS,
  type Door,
  type FloorLevelPlan,
  type FloorPlan,
  type RoomType,
  type WindowOpening,
} from "@/types/planner";

type RoofMode = "open" | "terrace" | "roof";

interface Palette extends Record<RoomType, string> {
  wall: string;
  paper: string;
  grid: string;
  accent: string;
}

interface WallAtom {
  wall: "horizontal" | "vertical";
  fixed: number;
  start: number;
  end: number;
}

interface WallBox {
  key: string;
  position: [number, number, number];
  size: [number, number, number];
}

function buildWallAtoms(floor: FloorLevelPlan): WallAtom[] {
  const atoms = new Map<string, WallAtom>();
  for (const room of floor.rooms) {
    const edges: WallAtom[] = [
      { wall: "horizontal", fixed: room.y, start: room.x, end: room.x + room.w },
      { wall: "horizontal", fixed: room.y + room.h, start: room.x, end: room.x + room.w },
      { wall: "vertical", fixed: room.x, start: room.y, end: room.y + room.h },
      { wall: "vertical", fixed: room.x + room.w, start: room.y, end: room.y + room.h },
    ];
    for (const edge of edges) {
      const cuts = [edge.start, edge.end];
      for (const other of floor.rooms) {
        const parallelEdges: WallAtom[] =
          edge.wall === "horizontal"
            ? [
                { wall: "horizontal", fixed: other.y, start: other.x, end: other.x + other.w },
                {
                  wall: "horizontal",
                  fixed: other.y + other.h,
                  start: other.x,
                  end: other.x + other.w,
                },
              ]
            : [
                { wall: "vertical", fixed: other.x, start: other.y, end: other.y + other.h },
                {
                  wall: "vertical",
                  fixed: other.x + other.w,
                  start: other.y,
                  end: other.y + other.h,
                },
              ];
        for (const candidate of parallelEdges) {
          if (Math.abs(candidate.fixed - edge.fixed) > 0.002) continue;
          if (candidate.start > edge.start && candidate.start < edge.end)
            cuts.push(candidate.start);
          if (candidate.end > edge.start && candidate.end < edge.end) cuts.push(candidate.end);
        }
      }
      const sorted = [...new Set(cuts.map((cut) => Math.round(cut * 1000) / 1000))].sort(
        (a, b) => a - b,
      );
      for (let index = 0; index < sorted.length - 1; index += 1) {
        const start = sorted[index]!;
        const end = sorted[index + 1]!;
        if (end - start < 0.002) continue;
        const key = `${edge.wall}:${edge.fixed.toFixed(2)}:${start.toFixed(2)}:${end.toFixed(2)}`;
        atoms.set(key, { wall: edge.wall, fixed: edge.fixed, start, end });
      }
    }
  }
  return [...atoms.values()];
}

function openingCenterAndFixed(opening: Door | WindowOpening) {
  const seg = opening.wall_segment;
  const cx = (seg.x1 + seg.x2) / 2;
  const cy = (seg.y1 + seg.y2) / 2;
  const fixed = seg.orientation === "horizontal" ? cy : cx;
  const center = seg.orientation === "horizontal" ? cx : cy;
  const length = "width" in opening ? opening.width : opening.length;
  return { orientation: seg.orientation, fixed, center, length };
}

function openingOnAtom(atom: WallAtom, opening: Door | WindowOpening): boolean {
  const { orientation, fixed, center, length } = openingCenterAndFixed(opening);
  return (
    orientation === atom.wall &&
    Math.abs(fixed - atom.fixed) < 0.03 &&
    center + length / 2 > atom.start &&
    center - length / 2 < atom.end
  );
}

function wallBoxesForFloor(floor: FloorLevelPlan, height: number): WallBox[] {
  const boxes: WallBox[] = [];
  const addBox = (
    atom: WallAtom,
    start: number,
    end: number,
    bottom: number,
    top: number,
    key: string,
  ) => {
    if (end - start < 0.015 || top - bottom < 0.015) return;
    const length = end - start;
    boxes.push({
      key,
      position:
        atom.wall === "horizontal"
          ? [(start + end) / 2, (bottom + top) / 2, atom.fixed]
          : [atom.fixed, (bottom + top) / 2, (start + end) / 2],
      size:
        atom.wall === "horizontal" ? [length, top - bottom, 0.13] : [0.13, top - bottom, length],
    });
  };
  buildWallAtoms(floor).forEach((atom, atomIndex) => {
    const openings = [
      ...floor.doors
        .filter((opening) => openingOnAtom(atom, opening))
        .map((opening) => ({ opening, kind: "door" as const })),
      ...floor.windows
        .filter((opening) => openingOnAtom(atom, opening))
        .map((opening) => ({ opening, kind: "window" as const })),
    ]
      .map((item) => {
        const { center, length } = openingCenterAndFixed(item.opening);
        return {
          ...item,
          start: Math.max(atom.start, center - length / 2),
          end: Math.min(atom.end, center + length / 2),
        };
      })
      .sort((a, b) => a.start - b.start);
    let cursor = atom.start;
    openings.forEach((item, index) => {
      addBox(atom, cursor, item.start, 0, height, `wall-${atomIndex}-solid-${index}`);
      if (item.kind === "door") {
        if (height > 6.6)
          addBox(atom, item.start, item.end, 6.6, height, `wall-${atomIndex}-door-${index}`);
      } else {
        const bathroom =
          floor.rooms.find((room) => room.id === (item.opening as WindowOpening).room_id)?.type ===
          "bathroom";
        const sill = bathroom ? 4.5 : 3;
        const windowHeight = bathroom ? 1.5 : 3;
        if (height > 1.6) {
          addBox(
            atom,
            item.start,
            item.end,
            0,
            Math.min(sill, height),
            `wall-${atomIndex}-sill-${index}`,
          );
          if (height > sill + windowHeight)
            addBox(
              atom,
              item.start,
              item.end,
              sill + windowHeight,
              height,
              `wall-${atomIndex}-header-${index}`,
            );
        }
      }
      cursor = Math.max(cursor, item.end);
    });
    addBox(atom, cursor, atom.end, 0, height, `wall-${atomIndex}-end`);
  });
  return boxes;
}

function ReadySignal() {
  const signaled = useRef(false);
  useFrame(() => {
    if (!signaled.current) {
      document.getElementById("plan-3d")?.setAttribute("data-scene-ready", "true");
      signaled.current = true;
    }
  });
  return null;
}

function FloorLevelMesh({
  plan,
  floor,
  yOffset,
  wallHeight,
  isHighlighted,
  dimmed,
  colors,
}: {
  plan: FloorPlan;
  floor: FloorLevelPlan;
  yOffset: number;
  wallHeight: number;
  isHighlighted: boolean;
  dimmed: boolean;
  colors: Palette;
}) {
  const walls = useMemo(() => wallBoxesForFloor(floor, wallHeight), [floor, wallHeight]);
  const { width, depth } = plan.buildable;
  const opacity = dimmed ? 0.58 : 1;

  return (
    <group position={[0, yOffset, 0]}>
      {floor.rooms.map((room) => (
        <mesh key={room.id} position={[room.x + room.w / 2, -0.1, room.y + room.h / 2]}>
          <boxGeometry args={[room.w, 0.2, room.h]} />
          <meshStandardMaterial
            color={colors[room.type]}
            roughness={0.92}
            transparent={dimmed}
            opacity={opacity}
          />
        </mesh>
      ))}
      {walls.map((wall) => (
        <mesh key={wall.key} position={wall.position}>
          <boxGeometry args={wall.size} />
          <meshStandardMaterial
            color={colors.wall}
            roughness={0.86}
            transparent={dimmed}
            opacity={opacity}
          />
        </mesh>
      ))}
      {plan.stair_core && plan.floors.length > 1 && (
        <group position={[plan.stair_core.x, 0, plan.stair_core.y]}>
          {[0, 1, 2, 3].map((step) => {
            const stepH = (wallHeight / 4) * (step + 1);
            const stepD = plan.stair_core!.h / 4;
            return (
              <mesh
                key={step}
                position={[plan.stair_core!.w / 2, stepH / 2, stepD * step + stepD / 2]}
              >
                <boxGeometry args={[plan.stair_core!.w * 0.84, stepH, stepD * 0.92]} />
                <meshStandardMaterial
                  color={colors.stairs}
                  roughness={0.85}
                  transparent={dimmed}
                  opacity={dimmed ? 0.45 : 0.85}
                />
              </mesh>
            );
          })}
        </group>
      )}
      {isHighlighted && plan.floors.length > 1 && (
        <group>
          <mesh position={[width / 2, -0.08, -0.16]}>
            <boxGeometry args={[width + 0.45, 0.24, 0.14]} />
            <meshStandardMaterial color={colors.accent} roughness={0.5} />
          </mesh>
          <mesh position={[width / 2, -0.08, depth + 0.16]}>
            <boxGeometry args={[width + 0.45, 0.24, 0.14]} />
            <meshStandardMaterial color={colors.accent} roughness={0.5} />
          </mesh>
          <mesh position={[-0.16, -0.08, depth / 2]}>
            <boxGeometry args={[0.14, 0.24, depth + 0.45]} />
            <meshStandardMaterial color={colors.accent} roughness={0.5} />
          </mesh>
          <mesh position={[width + 0.16, -0.08, depth / 2]}>
            <boxGeometry args={[0.14, 0.24, depth + 0.45]} />
            <meshStandardMaterial color={colors.accent} roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function RoofCap({
  width,
  depth,
  topY,
  mode,
  colors,
}: {
  width: number;
  depth: number;
  topY: number;
  mode: RoofMode;
  colors: Palette;
}) {
  if (mode === "open") return null;

  if (mode === "terrace") {
    const parapetH = 2.0;
    return (
      <group position={[0, topY, 0]}>
        <mesh position={[width / 2, 0.12, depth / 2]}>
          <boxGeometry args={[width + 0.3, 0.24, depth + 0.3]} />
          <meshStandardMaterial color={colors.balcony} roughness={0.9} />
        </mesh>
        <mesh position={[width / 2, 0.24 + parapetH / 2, 0.08]}>
          <boxGeometry args={[width + 0.3, parapetH, 0.16]} />
          <meshStandardMaterial color={colors.wall} roughness={0.85} />
        </mesh>
        <mesh position={[width / 2, 0.24 + parapetH / 2, depth - 0.08]}>
          <boxGeometry args={[width + 0.3, parapetH, 0.16]} />
          <meshStandardMaterial color={colors.wall} roughness={0.85} />
        </mesh>
        <mesh position={[0.08, 0.24 + parapetH / 2, depth / 2]}>
          <boxGeometry args={[0.16, parapetH, depth]} />
          <meshStandardMaterial color={colors.wall} roughness={0.85} />
        </mesh>
        <mesh position={[width - 0.08, 0.24 + parapetH / 2, depth / 2]}>
          <boxGeometry args={[0.16, parapetH, depth]} />
          <meshStandardMaterial color={colors.wall} roughness={0.85} />
        </mesh>
      </group>
    );
  }

  // Overhanging pitched architectural roof cap
  const overhang = 1.2;
  const roofWidth = width + overhang * 2;
  const roofDepth = depth + overhang * 2;
  const ridgeRadius = Math.max(roofWidth, roofDepth) * 0.56;
  const roofHeight = Math.min(6.5, Math.max(3.2, Math.min(width, depth) * 0.22));

  return (
    <group position={[width / 2, topY, depth / 2]}>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[roofWidth, 0.3, roofDepth]} />
        <meshStandardMaterial color={colors.wall} roughness={0.85} />
      </mesh>
      <mesh
        position={[0, 0.3 + roofHeight / 2, 0]}
        rotation={[0, Math.PI / 4, 0]}
        scale={[roofWidth / (ridgeRadius * Math.SQRT2), 1, roofDepth / (ridgeRadius * Math.SQRT2)]}
      >
        <coneGeometry args={[ridgeRadius, roofHeight, 4]} />
        <meshStandardMaterial color={colors.stairs} roughness={0.82} />
      </mesh>
    </group>
  );
}

function Model({
  plan,
  selectedFloorIndex,
  showAllFloors,
  explodeGap,
  lowWalls,
  roofMode,
  autoRotate,
  colors,
  stopRotation,
}: {
  plan: FloorPlan;
  selectedFloorIndex: number;
  showAllFloors: boolean;
  explodeGap: number;
  lowWalls: boolean;
  roofMode: RoofMode;
  autoRotate: boolean;
  colors: Palette;
  stopRotation: () => void;
}) {
  const floorsToRender = useMemo(() => {
    if (!showAllFloors) {
      const target = plan.floors[selectedFloorIndex] ?? plan.floors[0];
      return target ? [{ floor: target, yOffset: 0 }] : [];
    }
    let cursorY = 0;
    return plan.floors.map((floor) => {
      const entry = { floor, yOffset: cursorY };
      const levelHeight = floor.height_ft || DEFAULT_FLOOR_HEIGHT_FT;
      cursorY += levelHeight + explodeGap;
      return entry;
    });
  }, [plan.floors, selectedFloorIndex, showAllFloors, explodeGap]);

  const topFloorEntry = floorsToRender[floorsToRender.length - 1];
  const wallHeight = lowWalls ? 1.35 : 8.5;
  const topRoofY = topFloorEntry
    ? topFloorEntry.yOffset + (lowWalls ? 1.55 : topFloorEntry.floor.height_ft || DEFAULT_FLOOR_HEIGHT_FT)
    : 0;

  const footprintMax = Math.max(plan.buildable.width, plan.buildable.depth);
  const stackSpan = Math.max(footprintMax, topRoofY * 1.15);
  const targetY = showAllFloors ? topRoofY * 0.35 : wallHeight * 0.25;

  return (
    <>
      <color attach="background" args={[colors.paper]} />
      <ambientLight intensity={0.7} />
      <hemisphereLight intensity={0.65} />
      <directionalLight position={[14, 38, 18]} intensity={1.2} />
      <group position={[-plan.buildable.width / 2, 0, -plan.buildable.depth / 2]}>
        {floorsToRender.map(({ floor, yOffset }) => (
          <FloorLevelMesh
            key={floor.floor_index}
            plan={plan}
            floor={floor}
            yOffset={yOffset}
            wallHeight={wallHeight}
            isHighlighted={floor.floor_index === selectedFloorIndex}
            dimmed={
              showAllFloors &&
              plan.floors.length > 1 &&
              floor.floor_index !== selectedFloorIndex
            }
            colors={colors}
          />
        ))}
        {topFloorEntry && (
          <RoofCap
            width={plan.buildable.width}
            depth={plan.buildable.depth}
            topY={topRoofY}
            mode={roofMode}
            colors={colors}
          />
        )}
      </group>
      <gridHelper
        args={[stackSpan * 1.7, 24, colors.grid, colors.grid]}
        position={[0, -0.22, 0]}
      />
      <OrbitControls
        makeDefault
        target={[0, targetY, 0]}
        autoRotate={autoRotate}
        autoRotateSpeed={0.55}
        enableDamping
        minDistance={stackSpan * 0.5}
        maxDistance={stackSpan * 2.6}
        maxPolarAngle={Math.PI / 2.02}
        onStart={stopRotation}
      />
      <ReadySignal />
    </>
  );
}

export default function Plan3D({
  plan,
  selectedFloorIndex = 0,
}: {
  plan: FloorPlan;
  selectedFloorIndex?: number;
}) {
  const [lowWalls, setLowWalls] = useState(false);
  const [showAllFloors, setShowAllFloors] = useState(true);
  const [explodeGap, setExplodeGap] = useState(0);
  const [roofMode, setRoofMode] = useState<RoofMode>("open");
  const [autoRotate, setAutoRotate] = useState(true);
  const [colors, setColors] = useState<Palette | null>(null);

  useEffect(() => {
    const readColors = () => {
      const styles = getComputedStyle(document.documentElement);
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const read = (name: string) => {
        const value = styles.getPropertyValue(name).trim();
        if (!context) return value;
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
        return `rgb(${red}, ${green}, ${blue})`;
      };
      setColors({
        bedroom: read("--plan-bedroom"),
        bathroom: read("--plan-bathroom"),
        hall: read("--plan-hall"),
        kitchen: read("--plan-kitchen"),
        balcony: read("--plan-balcony"),
        stairs: read("--plan-stairs"),
        study: read("--plan-study"),
        passage: read("--plan-passage"),
        wall: read("--plan-3d-wall"),
        paper: read("--paper"),
        grid: read("--plan-grid"),
        accent: read("--primary"),
      });
    };
    readColors();
    const observer = new MutationObserver(readColors);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const isMultiFloor = plan.floors.length > 1;
  const activeFloorName = FLOOR_LABELS[selectedFloorIndex] ?? `Floor ${selectedFloorIndex + 1}`;
  const cameraBase = Math.max(plan.buildable.width, plan.buildable.depth);
  const stackHeightEstimate = isMultiFloor && showAllFloors ? plan.floors.length * 9 : 0;

  return (
    <div className="model-3d-shell" id="plan-3d" data-scene-ready="false">
      <div className="model-3d-toolbar">
        <span>
          <Box size={14} /> Interactive 3D
          {isMultiFloor && (
            <small className="toolbar-floor-tag">
              {showAllFloors ? `${activeFloorName} highlighted` : `${activeFloorName} only`}
            </small>
          )}
        </span>
        <div>
          <button
            type="button"
            onClick={() => setAutoRotate(true)}
            aria-label="Resume automatic rotation"
            title="Resume automatic rotation"
          >
            <Rotate3D size={14} />
          </button>
          <button
            type="button"
            className="wall-toggle"
            onClick={() => setLowWalls((value) => !value)}
            aria-pressed={lowWalls}
          >
            {lowWalls ? "Low walls" : "Full walls"}
          </button>
          {isMultiFloor && (
            <button
              type="button"
              className="wall-toggle"
              onClick={() => setShowAllFloors((value) => !value)}
              aria-pressed={!showAllFloors}
            >
              <Layers size={12} /> {showAllFloors ? "All floors" : "Selected floor"}
            </button>
          )}
        </div>
      </div>

      <div className="model-3d-subbar">
        <div className="roof-toggle-group" role="group" aria-label="Roof or terrace view">
          {(["open", "terrace", "roof"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={roofMode === mode ? "active" : ""}
              onClick={() => setRoofMode(mode)}
              aria-pressed={roofMode === mode}
            >
              {mode === "open" ? "Open" : mode === "terrace" ? "Terrace" : "Roof"}
            </button>
          ))}
        </div>
        {isMultiFloor && (
          <label className="explode-control">
            <span>Explode</span>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={explodeGap}
              disabled={!showAllFloors}
              aria-label="Exploded view floor spacing"
              onChange={(event) => setExplodeGap(Number(event.target.value))}
            />
            <output>{explodeGap.toFixed(1)} ft</output>
          </label>
        )}
      </div>

      <div className="canvas-wrap">
        {colors && (
          <Canvas
            key={`${plan.id}-${plan.floors.length}`}
            camera={{
              position: [
                plan.buildable.width * 1.15,
                cameraBase + stackHeightEstimate * 0.75,
                plan.buildable.depth * 1.3 + stackHeightEstimate * 0.45,
              ],
              fov: 42,
            }}
            dpr={[1, 1.5]}
          >
            <Model
              plan={plan}
              selectedFloorIndex={selectedFloorIndex}
              showAllFloors={showAllFloors}
              explodeGap={explodeGap}
              lowWalls={lowWalls}
              roofMode={roofMode}
              autoRotate={autoRotate}
              colors={colors}
              stopRotation={() => setAutoRotate(false)}
            />
          </Canvas>
        )}
      </div>
      <p>Drag to rotate · Scroll or pinch to zoom · Auto-rotation stops on interaction</p>
    </div>
  );
}
