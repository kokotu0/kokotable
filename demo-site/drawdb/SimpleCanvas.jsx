// drawDB · AGPL-3.0 · 열을 키보드로 연결하고 이동 범위를 캔버스 안으로 제한한다.
import { useEffect, useState, useRef } from "react";
import {
  Cardinality,
  tableColorStripHeight,
  tableFieldHeight,
  tableHeaderHeight,
  tableWidth,
} from "./.upstream/src/data/constants";
import { calcPath } from "./.upstream/src/utils/calcPath";

function Table({ table, grab, selected, pick, primary }) {
  const [isHovered, setIsHovered] = useState(false);
  const height =
    table.fields.length * (tableFieldHeight + 1) +
    tableHeaderHeight +
    tableColorStripHeight;

  return (
    <foreignObject
      key={table.name}
      x={table.x}
      y={table.y}
      width={tableWidth}
      height={height}
      className="drop-shadow-lg rounded-md cursor-move"
      onPointerDown={(e) => {
        // Required for onPointerLeave to trigger when a touch pointer leaves
        // https://stackoverflow.com/a/70976017/1137077
        e.target.releasePointerCapture(e.pointerId);

        if (!e.isPrimary) return;

        grab(e);
      }}
      onPointerEnter={(e) => e.isPrimary && setIsHovered(true)}
      onPointerLeave={(e) => e.isPrimary && setIsHovered(false)}
    >
      <div
        className={`border-2 ${
          isHovered ? "border-dashed border-blue-500" : "border-zinc-300"
        } select-none rounded-lg w-full bg-zinc-100 text-zinc-800`}
      >
        <div
          className={`h-[10px] w-full rounded-t-md`}
          style={{ backgroundColor: table.color }}
        />
        <div className="font-bold h-[40px] truncate leading-10 border-b border-zinc-400 bg-zinc-200 px-3 touch-none" title={table.name}>
          {table.base && <b className="base-label">기준</b>}{table.name} {table.label}
        </div>
        {table.fields.map((e, i) => (
          <button
            key={i}
            type="button"
            title={table.name + " · " + e.name}
            aria-label={table.name + " · " + e.name}
            aria-pressed={selected === i}
            className={`flex items-center gap-2 w-full text-left border-b border-gray-300 h-[37px] px-2 ${selected === i ? "bg-blue-200" : "hover:bg-blue-100"}`}
            onPointerDown={event => event.stopPropagation()}
            onClick={() => pick(i)}
          >
            <span className="text-blue-800">{primary.includes(i) ? "PK" : "●"}</span>
            <span className="truncate flex-1">{e.name}</span>
            <small>{e.type}</small>
          </button>
        ))}
      </div>
    </foreignObject>
  );
}

function Relationship({ relationship, tables }) {
  const pathRef = useRef();
  let start = { x: 0, y: 0 };
  let end = { x: 0, y: 0 };

  let cardinalityStart = "1";
  let cardinalityEnd = "1";

  switch (relationship.cardinality) {
    case Cardinality.MANY_TO_ONE:
      cardinalityStart = "n";
      cardinalityEnd = "1";
      break;
    case Cardinality.ONE_TO_MANY:
      cardinalityStart = "1";
      cardinalityEnd = "n";
      break;
    case Cardinality.ONE_TO_ONE:
      cardinalityStart = "1";
      cardinalityEnd = "1";
      break;
    default:
      break;
  }

  const length = 32;
  const [refAquired, setRefAquired] = useState(false);
  useEffect(() => {
    setRefAquired(true);
  }, []);

  if (refAquired) {
    const pathLength = pathRef.current.getTotalLength();
    const point1 = pathRef.current.getPointAtLength(length);
    start = { x: point1.x, y: point1.y };
    const point2 = pathRef.current.getPointAtLength(pathLength - length);
    end = { x: point2.x, y: point2.y };
  }

  return (
    <g className="select-none">
      <path
        ref={pathRef}
        d={calcPath({
          startFieldIndex: relationship.startFieldId,
          endFieldIndex: relationship.endFieldId,
          startTable: tables[relationship.startTableId],
          endTable: tables[relationship.endTableId],
        })}
        stroke="gray"
        fill="none"
        strokeWidth={2}
      />
      {pathRef.current && (
        <>
          <circle cx={start.x} cy={start.y} r="12" fill="#3b536b" />
          <text
            x={start.x}
            y={start.y}
            fill="white"
            strokeWidth="0.5"
            textAnchor="middle"
            alignmentBaseline="middle"
          >
            {cardinalityStart}
          </text>
          <circle cx={end.x} cy={end.y} r="12" fill="#3b536b" />
          <text
            x={end.x}
            y={end.y}
            fill="white"
            strokeWidth="0.5"
            textAnchor="middle"
            alignmentBaseline="middle"
          >
            {cardinalityEnd}
          </text>
        </>
      )}
    </g>
  );
}

export default function SimpleCanvas({ diagram, zoom, pick, selected, width, height }) {
  const [tables, setTables] = useState(diagram.tables);
  const [dragging, setDragging] = useState(-1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const grabTable = (e, id) => {
    setDragging(id);
    setOffset({
      x: e.clientX / zoom - tables[id].x,
      y: e.clientY / zoom - tables[id].y,
    });
  };

  const moveTable = (e) => {
    if (dragging !== -1) {
      const dx = e.clientX / zoom - offset.x;
      const dy = e.clientY / zoom - offset.y;
      setTables((prev) =>
        prev.map((table, i) =>
          i === dragging ? { ...table, x: Math.min(width - tableWidth, Math.max(0, dx)), y: Math.min(height - (tableFieldHeight + 1) * table.fields.length - 60, Math.max(0, dy)) } : table,
        ),
      );
    }
  };

  const releaseTable = () => {
    setDragging(-1);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <svg
      width={width * zoom} height={height * zoom} onPointerCancel={releaseTable}
      onPointerUp={(e) => e.isPrimary && releaseTable()}
      onPointerMove={(e) => e.isPrimary && moveTable(e)}
      onPointerLeave={(e) => e.isPrimary && releaseTable()}
    >
      <defs>
        <pattern
          id="pattern-circles"
          x="0"
          y="0"
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
        >
          <circle
            id="pattern-circle"
            cx="4"
            cy="4"
            r="0.85"
            fill="rgb(99, 152, 191)"
          ></circle>
        </pattern>
      </defs>
      <rect
        x="0"
        y="0"
        width="100%"
        height="100%"
        fill="url(#pattern-circles)"
      ></rect>
      <g
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: "top left",
        }}
      >
        {diagram.relationships.map((r, i) => (
          <Relationship key={i} relationship={r} tables={tables} />
        ))}
        {tables.map((t, i) => (
          <Table key={i} table={t}
            primary={diagram.relationships.filter(r => r.endTableId === i).map(r => r.endFieldId)} selected={selected?.table === i ? selected.field : -1} pick={j => pick(i, j)} grab={(e) => grabTable(e, i)} />
        ))}
      </g>
    </svg>
  );
}
