import type { Door, FloorPlan, RoomType, StairCore } from "@/types/planner";

const roomFill: Record<RoomType, string> = {
  bedroom: "var(--plan-bedroom)",
  bathroom: "var(--plan-bathroom)",
  hall: "var(--plan-hall)",
  kitchen: "var(--plan-kitchen)",
  balcony: "var(--plan-balcony)",
  stairs: "var(--plan-stairs)",
  study: "var(--plan-study)",
  passage: "var(--plan-passage)",
};

function DoorDrawing({ door, detailed }: { door: Door; detailed: boolean }) {
  const seg = door.wall_segment;
  const cx = (seg.x1 + seg.x2) / 2;
  const cy = (seg.y1 + seg.y2) / 2;
  const half = door.width / 2;
  const swing = door.swing;
  const gap = (
    <line
      x1={seg.orientation === "horizontal" ? cx - half : cx}
      y1={seg.orientation === "horizontal" ? cy : cy - half}
      x2={seg.orientation === "horizontal" ? cx + half : cx}
      y2={seg.orientation === "horizontal" ? cy : cy + half}
      stroke="var(--plan-floor-gap)"
      strokeWidth={detailed ? 0.32 : 0.42}
    />
  );
  if (!detailed) return gap;
  if (seg.orientation === "horizontal") {
    const hingeX = cx - half;
    const openY = cy + swing * door.width;
    return (
      <g className="plan-door">
        {gap}
        <line x1={hingeX} y1={cy} x2={hingeX} y2={openY} />
        <path
          d={`M ${cx + half} ${cy} A ${door.width} ${door.width} 0 0 ${swing === 1 ? 1 : 0} ${hingeX} ${openY}`}
        />
      </g>
    );
  }
  const hingeY = cy - half;
  const openX = cx + swing * door.width;
  return (
    <g className="plan-door">
      {gap}
      <line x1={cx} y1={hingeY} x2={openX} y2={hingeY} />
      <path
        d={`M ${cx} ${cy + half} A ${door.width} ${door.width} 0 0 ${swing === 1 ? 0 : 1} ${openX} ${hingeY}`}
      />
    </g>
  );
}

function StairCoreOverlay({ stairCore, detailed }: { stairCore: StairCore; detailed: boolean }) {
  const treadCount = 5;
  const horizontalTreads = stairCore.w >= stairCore.h;
  return (
    <g className="plan-stair-core" pointerEvents="none">
      <rect
        x={stairCore.x + 0.08}
        y={stairCore.y + 0.08}
        width={Math.max(0.2, stairCore.w - 0.16)}
        height={Math.max(0.2, stairCore.h - 0.16)}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={detailed ? 0.12 : 0.16}
        strokeDasharray="0.45 0.28"
        opacity={0.85}
      />
      {detailed &&
        Array.from({ length: treadCount }, (_, i) => {
          const t = (i + 1) / (treadCount + 1);
          return horizontalTreads ? (
            <line
              key={i}
              x1={stairCore.x + stairCore.w * t}
              y1={stairCore.y + 0.15}
              x2={stairCore.x + stairCore.w * t}
              y2={stairCore.y + stairCore.h - 0.15}
              stroke="var(--primary)"
              strokeWidth={0.06}
              opacity={0.45}
            />
          ) : (
            <line
              key={i}
              x1={stairCore.x + 0.15}
              y1={stairCore.y + stairCore.h * t}
              x2={stairCore.x + stairCore.w - 0.15}
              y2={stairCore.y + stairCore.h * t}
              stroke="var(--primary)"
              strokeWidth={0.06}
              opacity={0.45}
            />
          );
        })}
      {detailed && (
        <text
          x={stairCore.x + stairCore.w / 2}
          y={stairCore.y + stairCore.h - 0.35}
          textAnchor="middle"
          fontSize={0.46}
          fontWeight={650}
          fill="var(--primary)"
        >
          STAIR CORE
        </text>
      )}
    </g>
  );
}

export function Plan2D({
  plan,
  floorIndex = 0,
  detailed = false,
  highlightSelected = false,
}: {
  plan: FloorPlan;
  floorIndex?: number;
  detailed?: boolean;
  highlightSelected?: boolean;
}) {
  const floor = plan.floors[floorIndex] ?? plan.floors[0];
  if (!floor) return null;

  const { width, depth } = plan.buildable;
  const isGround = floor.floor_index === 0;
  const entry = isGround ? floor.entry : null;
  const entryX = entry?.x ?? width / 2;
  const fontSize = detailed
    ? Math.max(0.65, Math.min(1.05, width / 30))
    : Math.max(1.15, width / 18);

  return (
    <svg
      className={`floor-plan-svg ${detailed ? "detailed" : "thumbnail"} ${highlightSelected ? "floor-highlighted" : ""}`}
      viewBox={`-3 -7 ${width + 6} ${depth + 12}`}
      role="img"
      aria-label={`2D ${floor.name} floor plan with ${floor.counts.bedrooms} bedrooms and ${floor.counts.bathrooms} bathrooms`}
    >
      <rect
        x={0}
        y={0}
        width={width}
        height={depth}
        fill="var(--plan-base)"
        stroke={highlightSelected ? "var(--primary)" : "none"}
        strokeWidth={highlightSelected ? 0.22 : 0}
      />
      {floor.rooms.map((room) => (
        <g key={room.id}>
          <rect
            x={room.x}
            y={room.y}
            width={room.w}
            height={room.h}
            fill={roomFill[room.type]}
            stroke="var(--plan-wall)"
            strokeWidth={detailed ? 0.12 : 0.18}
          />
          <text
            x={room.x + room.w / 2}
            y={room.y + room.h / 2 - (detailed ? 0.35 : 0)}
            textAnchor="middle"
            fontSize={fontSize}
            fontWeight={650}
            fill="var(--plan-ink)"
          >
            {detailed ? room.name : room.code}
          </text>
          {detailed && (
            <text
              x={room.x + room.w / 2}
              y={room.y + room.h / 2 + fontSize * 1.15}
              textAnchor="middle"
              fontSize={fontSize * 0.72}
              fill="var(--plan-muted)"
            >
              {room.w.toFixed(1)} × {room.h.toFixed(1)} ft
            </text>
          )}
        </g>
      ))}
      {plan.stair_core && plan.floors.length > 1 && (
        <StairCoreOverlay stairCore={plan.stair_core} detailed={detailed} />
      )}
      {floor.windows.map((windowItem) => {
        const seg = windowItem.wall_segment;
        const cx = (seg.x1 + seg.x2) / 2;
        const cy = (seg.y1 + seg.y2) / 2;
        return (
          <g key={windowItem.id}>
            <line
              x1={seg.orientation === "horizontal" ? cx - windowItem.length / 2 : cx}
              y1={seg.orientation === "horizontal" ? cy : cy - windowItem.length / 2}
              x2={seg.orientation === "horizontal" ? cx + windowItem.length / 2 : cx}
              y2={seg.orientation === "horizontal" ? cy : cy + windowItem.length / 2}
              stroke="var(--plan-floor-gap)"
              strokeWidth={0.34}
            />
            <line
              x1={seg.orientation === "horizontal" ? cx - windowItem.length / 2 : cx - 0.12}
              y1={seg.orientation === "horizontal" ? cy - 0.12 : cy - windowItem.length / 2}
              x2={seg.orientation === "horizontal" ? cx + windowItem.length / 2 : cx + 0.12}
              y2={seg.orientation === "horizontal" ? cy + 0.12 : cy + windowItem.length / 2}
              stroke="var(--plan-window)"
              strokeWidth={0.24}
            />
          </g>
        );
      })}
      {floor.doors.map((door) => (
        <DoorDrawing key={door.id} door={door} detailed={detailed} />
      ))}
      <text
        x={width / 2}
        y={-4.6}
        textAnchor="middle"
        fontSize={detailed ? 0.85 : 1.35}
        fontWeight={650}
        letterSpacing={0.12}
        fill="var(--plan-muted)"
      >
        FRONT · ROAD SIDE
      </text>
      {entry && (
        <>
          <path
            d={`M ${entryX} -2.7 L ${entryX} -0.5 M ${entryX - 0.65} -1.35 L ${entryX} -0.5 L ${entryX + 0.65} -1.35`}
            fill="none"
            stroke="var(--plan-entry)"
            strokeWidth={0.18}
          />
          {detailed && (
            <text
              x={entryX}
              y={-3.05}
              textAnchor="middle"
              fontSize={0.58}
              fill="var(--plan-entry)"
            >
              MAIN ENTRY
            </text>
          )}
        </>
      )}
    </svg>
  );
}
