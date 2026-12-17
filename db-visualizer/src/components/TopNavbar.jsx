import React, { useMemo } from "react";

const LAYOUTS = [
  ["columns", "Colonne"],
  ["focus", "Focus relazione"],
  ["force", "Rete / Forze"],
];
const NODE_LIMITS = [100, 250, 500];
const EDGE_TYPES = [
  ["foreignKey", "FK"],
  ["junction", "N:N"],
];
const TABLE_LABELS = {
  departments: "departments",
  degrees: "degrees",
  courses: "courses",
  exams: "exams",
  teachers: "teachers",
  students: "students",
};

function getRelationKey(edge) {
  return `${edge.sourceTable}->${edge.targetTable}`;
}

export default function TopNavbar({
  edges = [],
  layoutMode = "columns",
  onLayoutModeChange = () => {},
  edgeFilters = { types: ["foreignKey", "junction"], relations: null },
  onEdgeFiltersChange = () => {},
  highlightSelection = true,
  onHighlightSelectionChange = () => {},
  showLabels = true,
  onShowLabelsChange = () => {},
  nodeLimit = 250,
  onNodeLimitChange = () => {},
}) {
  const relations = useMemo(() => {
    const uniqueRelations = new Map();
    for (const edge of edges) {
      const key = getRelationKey(edge);
      if (!uniqueRelations.has(key)) {
        uniqueRelations.set(
          key,
          `${TABLE_LABELS[edge.sourceTable] ?? edge.sourceTable} → ${
            TABLE_LABELS[edge.targetTable] ?? edge.targetTable
          }`,
        );
      }
    }
    return [...uniqueRelations.entries()];
  }, [edges]);

  function toggleType(type) {
    const selectedTypes = edgeFilters.types ?? ["foreignKey", "junction"];
    onEdgeFiltersChange({
      ...edgeFilters,
      types: selectedTypes.includes(type)
        ? selectedTypes.filter((item) => item !== type)
        : [...selectedTypes, type],
    });
  }

  function toggleRelation(relationKey) {
    const selectedRelations =
      edgeFilters.relations ?? relations.map(([key]) => key);
    onEdgeFiltersChange({
      ...edgeFilters,
      relations: selectedRelations.includes(relationKey)
        ? selectedRelations.filter((key) => key !== relationKey)
        : [...selectedRelations, relationKey],
    });
  }

  const activeRelations = new Set(
    edgeFilters.relations ?? relations.map(([key]) => key),
  );
  const selectedTypes = edgeFilters.types ?? ["foreignKey", "junction"];

  return (
    <nav className="top-navbar" aria-label="Controlli della visualizzazione">
      <label className="top-navbar-control">
        <span>Layout</span>
        <select
          value={layoutMode}
          onChange={(event) => onLayoutModeChange(event.target.value)}
          aria-label="Modalità layout"
        >
          {LAYOUTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="top-navbar-filters">
        <legend>Relazioni</legend>
        <div className="top-navbar-options">
          {EDGE_TYPES.map(([value, label]) => (
            <label key={value}>
              <input
                type="checkbox"
                checked={selectedTypes.includes(value)}
                onChange={() => toggleType(value)}
              />
              {label}
            </label>
          ))}
          {relations.map(([key, label]) => (
            <label key={key} title={label}>
              <input
                type="checkbox"
                checked={activeRelations.has(key)}
                onChange={() => toggleRelation(key)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="top-navbar-toggle">
        <input
          type="checkbox"
          checked={highlightSelection}
          onChange={(event) => onHighlightSelectionChange(event.target.checked)}
        />
        Evidenzia e sposta selezione
      </label>
      <label className="top-navbar-toggle">
        <input
          type="checkbox"
          checked={showLabels}
          onChange={(event) => onShowLabelsChange(event.target.checked)}
        />
        Mostra etichette
      </label>

      <label className="top-navbar-control top-navbar-limit">
        <span>Limite nodi</span>
        <select
          value={nodeLimit}
          onChange={(event) => onNodeLimitChange(Number(event.target.value))}
          aria-label="Limite nodi visibili"
        >
          {NODE_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit}
            </option>
          ))}
        </select>
      </label>
    </nav>
  );
}
