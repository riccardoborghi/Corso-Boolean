import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GRAPH_THEME, NODE_STYLES } from "../graph/graphConfig.js";

const TABLE_ORDER = Object.keys(NODE_STYLES);
const EMPTY_GRAPH = { nodes: [], edges: [] };

function getEndpointId(endpoint) {
  return typeof endpoint === "object" ? endpoint?.id : endpoint;
}

function makeLayout(nodes) {
  const grouped = new Map();
  for (const node of nodes) {
    if (!grouped.has(node.table)) grouped.set(node.table, []);
    grouped.get(node.table).push(node);
  }

  const tables = [...grouped.keys()].sort((left, right) => {
    const leftOrder = TABLE_ORDER.indexOf(left);
    const rightOrder = TABLE_ORDER.indexOf(right);
    if (leftOrder === -1 && rightOrder === -1) return left.localeCompare(right);
    if (leftOrder === -1) return 1;
    if (rightOrder === -1) return -1;
    return leftOrder - rightOrder;
  });
  const laneWidths = tables.map((tableName) =>
    Math.max(180, Math.ceil(Math.sqrt(grouped.get(tableName).length)) * 40),
  );
  const gap = 48;
  const totalWidth =
    laneWidths.reduce((total, width) => total + width, 0) +
    Math.max(0, tables.length - 1) * gap;
  let laneStart = -totalWidth / 2;
  const positions = new Map();

  tables.forEach((tableName, tableIndex) => {
    const tableNodes = grouped.get(tableName);
    const columns = Math.ceil(Math.sqrt(tableNodes.length));
    const rows = Math.ceil(tableNodes.length / columns);
    const laneWidth = laneWidths[tableIndex];
    const centerX = laneStart + laneWidth / 2;

    tableNodes.forEach((node, nodeIndex) => {
      const column = nodeIndex % columns;
      const row = Math.floor(nodeIndex / columns);
      positions.set(node.id, {
        x: centerX + (column - (columns - 1) / 2) * 40,
        y: (row - (rows - 1) / 2) * 40,
      });
    });

    laneStart += laneWidth + gap;
  });

  return positions;
}

function pointToSegmentDistance(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }

  const projection = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) /
        lengthSquared,
    ),
  );
  return Math.hypot(
    point.x - (start.x + projection * dx),
    point.y - (start.y + projection * dy),
  );
}

function drawShape(context, shape, x, y, radius) {
  context.beginPath();
  if (shape === "square") {
    context.rect(x - radius, y - radius, radius * 2, radius * 2);
  } else if (shape === "diamond") {
    context.moveTo(x, y - radius * 1.35);
    context.lineTo(x + radius * 1.35, y);
    context.lineTo(x, y + radius * 1.35);
    context.lineTo(x - radius * 1.35, y);
    context.closePath();
  } else if (shape === "triangle") {
    context.moveTo(x, y - radius * 1.3);
    context.lineTo(x + radius * 1.2, y + radius);
    context.lineTo(x - radius * 1.2, y + radius);
    context.closePath();
  } else if (shape === "hexagon") {
    for (let side = 0; side < 6; side += 1) {
      const angle = (Math.PI / 3) * side - Math.PI / 6;
      const pointX = x + Math.cos(angle) * radius * 1.2;
      const pointY = y + Math.sin(angle) * radius * 1.2;
      if (side === 0) context.moveTo(pointX, pointY);
      else context.lineTo(pointX, pointY);
    }
    context.closePath();
  } else {
    context.arc(x, y, radius, 0, Math.PI * 2);
  }
}

function matchesSearch(node, searchTerm) {
  if (!searchTerm) return true;
  const needle = searchTerm.toLocaleLowerCase("it");
  return [node.label, node.table, ...Object.values(node.data ?? {})]
    .filter((value) => value !== null && value !== undefined)
    .some((value) => String(value).toLocaleLowerCase("it").includes(needle));
}

function getHitAt(clientX, clientY, canvas, dimensions, view, graph, positions) {
  const bounds = canvas.getBoundingClientRect();
  const screenX = clientX - bounds.left;
  const screenY = clientY - bounds.top;
  const point = {
    x: (screenX - dimensions.width / 2 - view.x) / view.scale,
    y: (screenY - dimensions.height / 2 - view.y) / view.scale,
  };

  let closestNode = null;
  let closestNodeDistance = Infinity;
  for (let index = graph.nodes.length - 1; index >= 0; index -= 1) {
    const node = graph.nodes[index];
    const position = positions.get(node.id);
    if (!position) continue;

    const distance = Math.hypot(point.x - position.x, point.y - position.y);
    if (distance <= node.radius + 6 / view.scale && distance < closestNodeDistance) {
      closestNode = node;
      closestNodeDistance = distance;
    }
  }
  if (closestNode) return { type: "node", item: closestNode, screenX, screenY };

  let closestEdge = null;
  let closestEdgeDistance = 8 / view.scale;
  for (const edge of graph.edges) {
    const start = positions.get(getEndpointId(edge.source));
    const end = positions.get(getEndpointId(edge.target));
    if (!start || !end) continue;

    const distance = pointToSegmentDistance(point, start, end);
    if (distance < closestEdgeDistance) {
      closestEdge = edge;
      closestEdgeDistance = distance;
    }
  }

  return closestEdge
    ? { type: "edge", item: closestEdge, screenX, screenY }
    : null;
}

function fitView(positions, dimensions) {
  if (positions.size === 0 || dimensions.width === 0 || dimensions.height === 0) {
    return { x: 0, y: 0, scale: 1 };
  }

  const points = [...positions.values()];
  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y));
  const maxY = Math.max(...points.map((point) => point.y));
  const scale = Math.max(
    0.18,
    Math.min(
      1.25,
      (dimensions.width - 80) / Math.max(1, maxX - minX + 100),
      (dimensions.height - 80) / Math.max(1, maxY - minY + 100),
    ),
  );

  return {
    x: -((minX + maxX) / 2) * scale,
    y: -((minY + maxY) / 2) * scale,
    scale,
  };
}

export default function GraphCanvas({
  graph = EMPTY_GRAPH,
  searchTerm = "",
  nodeTypeFilter = "",
  selection = null,
  onSelectionChange = () => {},
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const viewRef = useRef({ x: 0, y: 0, scale: 1 });
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(viewRef.current);
  const [hovered, setHovered] = useState(null);
  const positions = useMemo(() => makeLayout(graph.nodes), [graph.nodes]);
  const graphKey = useMemo(
    () => graph.nodes.map((node) => node.id).join("|"),
    [graph.nodes],
  );
  const nodesById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph.nodes],
  );

  const updateView = useCallback((nextView) => {
    viewRef.current = nextView;
    setView(nextView);
  }, []);

  const fitToView = useCallback(() => {
    updateView(fitView(positions, dimensions));
  }, [dimensions, positions, updateView]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const measure = () => {
      const bounds = container.getBoundingClientRect();
      setDimensions({
        width: Math.max(1, bounds.width),
        height: Math.max(1, bounds.height),
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    updateView(fitView(positions, dimensions));
    setHovered(null);
  }, [dimensions, graphKey, positions, updateView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || dimensions.width === 0 || dimensions.height === 0) return;

    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(dimensions.width * ratio);
    const pixelHeight = Math.round(dimensions.height * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, dimensions.width, dimensions.height);
    context.fillStyle = GRAPH_THEME.background;
    context.fillRect(0, 0, dimensions.width, dimensions.height);

    context.save();
    context.strokeStyle = "rgba(45, 50, 48, 0.055)";
    context.lineWidth = 1;
    for (let x = 20; x < dimensions.width; x += 32) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, dimensions.height);
      context.stroke();
    }
    for (let y = 20; y < dimensions.height; y += 32) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(dimensions.width, y);
      context.stroke();
    }
    context.restore();

    context.save();
    context.translate(
      dimensions.width / 2 + view.x,
      dimensions.height / 2 + view.y,
    );
    context.scale(view.scale, view.scale);

    const selectedNodeId =
      selection?.type === "node" ? selection.item.id : null;
    const selectedEdgeId =
      selection?.type === "edge" ? selection.item.id : null;
    const hoveredNodeId = hovered?.type === "node" ? hovered.item.id : null;
    const hoveredEdgeId = hovered?.type === "edge" ? hovered.item.id : null;
    const filtering = Boolean(searchTerm || nodeTypeFilter);
    const matchingNodeIds = new Set(
      graph.nodes
        .filter(
          (node) =>
            (!nodeTypeFilter || node.table === nodeTypeFilter) &&
            matchesSearch(node, searchTerm),
        )
        .map((node) => node.id),
    );
    const tableNodeCounts = new Map();
    for (const node of graph.nodes) {
      tableNodeCounts.set(node.table, (tableNodeCounts.get(node.table) ?? 0) + 1);
    }

    for (const edge of graph.edges) {
      const sourceId = getEndpointId(edge.source);
      const targetId = getEndpointId(edge.target);
      const source = positions.get(sourceId);
      const target = positions.get(targetId);
      if (!source || !target) continue;

      const highlighted =
        edge.id === selectedEdgeId || edge.id === hoveredEdgeId;
      const sourceMatches = matchingNodeIds.has(sourceId);
      const targetMatches = matchingNodeIds.has(targetId);
      const alpha = !filtering
        ? edge.opacity
        : sourceMatches && targetMatches
          ? edge.opacity
          : sourceMatches || targetMatches
            ? edge.opacity * 0.42
            : edge.opacity * 0.12;

      context.save();
      context.globalAlpha = highlighted ? 1 : alpha;
      context.strokeStyle = highlighted ? "#8f6030" : edge.color;
      context.lineWidth = (highlighted ? edge.width + 1 : edge.width) / view.scale;
      context.setLineDash(
        edge.dashLength ? [edge.dashLength / view.scale] : [],
      );
      context.beginPath();
      context.moveTo(source.x, source.y);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.restore();
    }

    for (const node of graph.nodes) {
      const position = positions.get(node.id);
      if (!position) continue;

      const selected = node.id === selectedNodeId;
      const highlighted = selected || node.id === hoveredNodeId;
      const matches = matchingNodeIds.has(node.id);
      context.save();
      context.globalAlpha = filtering && !matches ? 0.18 : 1;
      context.shadowColor = highlighted ? `${node.color}aa` : "transparent";
      context.shadowBlur = highlighted ? 18 / view.scale : 0;
      drawShape(context, node.shape, position.x, position.y, node.radius);
      context.fillStyle = node.color;
      context.fill();
      context.shadowBlur = 0;
      context.lineWidth = (highlighted ? 2 : 1.2) / view.scale;
      context.strokeStyle = highlighted ? "#3d3326" : "rgba(34, 39, 38, 0.8)";
      context.stroke();

      const showLabel =
        highlighted ||
        (view.scale > 1.2 &&
          (tableNodeCounts.get(node.table) < 70 || view.scale > 1.65)) ||
        (view.scale > 0.72 &&
          matches &&
          (nodeTypeFilter === node.table || searchTerm));
      if (showLabel) {
        context.globalAlpha = 1;
        context.font = `600 ${11 / view.scale}px Inter, system-ui, sans-serif`;
        context.textAlign = "left";
        context.textBaseline = "middle";
        context.fillStyle = GRAPH_THEME.foreground;
        context.fillText(
          node.label,
          position.x + node.radius + 6,
          position.y,
          220 / view.scale,
        );
      }
      context.restore();
    }

    context.restore();
  }, [
    dimensions,
    graph,
    hovered,
    nodeTypeFilter,
    positions,
    searchTerm,
    selection,
    view,
  ]);

  function handlePointerDown(event) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      viewX: viewRef.current.x,
      viewY: viewRef.current.y,
      moved: false,
    };
  }

  function handlePointerMove(event) {
    const drag = dragRef.current;
    if (drag?.pointerId === event.pointerId) {
      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;
      if (Math.abs(deltaX) + Math.abs(deltaY) > 3) drag.moved = true;
      updateView({
        ...viewRef.current,
        x: drag.viewX + deltaX,
        y: drag.viewY + deltaY,
      });
      if (drag.moved) setHovered(null);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const hit = getHitAt(
      event.clientX,
      event.clientY,
      canvas,
      dimensions,
      viewRef.current,
      graph,
      positions,
    );
    if (!hit) {
      setHovered(null);
      return;
    }

    setHovered((current) =>
      current?.type === hit.type && current.item.id === hit.item.id
        ? current
        : {
            ...hit,
            x: hit.screenX,
            y: hit.screenY,
          },
    );
  }

  function handlePointerUp(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (!drag.moved) {
      const canvas = canvasRef.current;
      const hit = canvas
        ? getHitAt(
            event.clientX,
            event.clientY,
            canvas,
            dimensions,
            viewRef.current,
            graph,
            positions,
          )
        : null;
      onSelectionChange(hit ? { type: hit.type, item: hit.item } : null);
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleWheel(event) {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const bounds = canvas.getBoundingClientRect();
    const cursorX = event.clientX - bounds.left - dimensions.width / 2;
    const cursorY = event.clientY - bounds.top - dimensions.height / 2;
    const current = viewRef.current;
    const scale = Math.max(
      0.18,
      Math.min(3, current.scale * (event.deltaY < 0 ? 1.12 : 0.89)),
    );
    updateView({
      scale,
      x: cursorX - ((cursorX - current.x) / current.scale) * scale,
      y: cursorY - ((cursorY - current.y) / current.scale) * scale,
    });
  }

  function zoomAtCenter(factor) {
    const current = viewRef.current;
    const scale = Math.max(0.18, Math.min(3, current.scale * factor));
    updateView({
      scale,
      x: (-current.x / current.scale) * scale,
      y: (-current.y / current.scale) * scale,
    });
  }

  const tooltip = hovered
    ? hovered.type === "node"
      ? {
          title: hovered.item.label,
          subtitle: NODE_STYLES[hovered.item.table]?.label ?? hovered.item.table,
        }
      : {
          title: hovered.item.label,
          subtitle: `${hovered.item.sourceTable} → ${hovered.item.targetTable}`,
        }
    : null;

  return (
    <div className="graph-canvas-shell">
      <div className="graph-canvas-toolbar" aria-label="Controlli del grafo">
        <button
          type="button"
          onClick={() => zoomAtCenter(1.2)}
          aria-label="Ingrandisci il grafo"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => zoomAtCenter(0.84)}
          aria-label="Riduci il grafo"
        >
          −
        </button>
        <button type="button" onClick={fitToView}>
          Centra
        </button>
      </div>

      <div ref={containerRef} className="graph-canvas-stage">
        <canvas
          ref={canvasRef}
          className="graph-canvas"
          aria-label="Grafo relazionale universitario. Trascina per spostarti, usa la rotella per lo zoom e seleziona nodi o archi per i dettagli."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onPointerLeave={() => {
            if (!dragRef.current) setHovered(null);
          }}
          onWheel={handleWheel}
        />
        {graph.nodes.length === 0 && (
          <div className="graph-empty-state">
            <strong>Nessun nodo da visualizzare</strong>
            <span>Modifica i filtri per caricare le entità del database.</span>
          </div>
        )}
        {tooltip && (
          <div
            className="graph-hover-card"
            role="tooltip"
            style={{
              left: Math.min(
                Math.max(12, hovered.x + 14),
                Math.max(12, dimensions.width - 238),
              ),
              top: Math.min(
                Math.max(12, hovered.y + 14),
                Math.max(12, dimensions.height - 72),
              ),
            }}
          >
            <strong>{tooltip.title}</strong>
            <span>{tooltip.subtitle}</span>
          </div>
        )}
      </div>
      <div className="graph-canvas-caption">
        <span>Trascina per spostare</span>
        <span>Rotella per zoom</span>
        <span>Seleziona un nodo o un arco</span>
      </div>
    </div>
  );
}
