export const GRAPH_THEME = Object.freeze({
  background: "#f3f0e8",
  foreground: "#282b2d",
  muted: "#6b7072",
});

export const NODE_STYLES = Object.freeze({
  departments: Object.freeze({
    label: "Dipartimenti",
    color: "#b58b4d",
    shape: "hexagon",
    radius: 12,
    labelFields: ["name"],
  }),
  degrees: Object.freeze({
    label: "Corsi di laurea",
    color: "#718f80",
    shape: "diamond",
    radius: 10,
    labelFields: ["name"],
  }),
  courses: Object.freeze({
    label: "Insegnamenti",
    color: "#6f8fa8",
    shape: "circle",
    radius: 7,
    labelFields: ["name"],
  }),
  exams: Object.freeze({
    label: "Appelli",
    color: "#b46f68",
    shape: "square",
    radius: 6,
    labelFields: ["date", "location"],
  }),
  teachers: Object.freeze({
    label: "Docenti",
    color: "#8d78a3",
    shape: "triangle",
    radius: 8,
    labelFields: ["name", "surname"],
  }),
  students: Object.freeze({
    label: "Studenti",
    color: "#7f8e98",
    shape: "circle",
    radius: 5,
    labelFields: ["name", "surname"],
  }),
});

export const UNKNOWN_NODE_STYLE = Object.freeze({
  label: "Altre entità",
  color: "#8b8b86",
  shape: "circle",
  radius: 7,
  labelFields: ["name", "title", "label"],
});

export const EDGE_STYLES = Object.freeze({
  foreignKey: Object.freeze({
    color: "#777b78",
    opacity: 0.48,
    width: 1,
    dashLength: 0,
  }),
  junction: Object.freeze({
    color: "#b58b4d",
    opacity: 0.78,
    width: 1.4,
    dashLength: 0,
  }),
});

export const JUNCTION_LABELS = Object.freeze({
  course_teacher: "tenuto da",
  exam_student: "sostiene",
});

export const GRAPH_LIMITS = Object.freeze({
  maxNodes: 250,
  maxEdges: 600,
  defaultTables: Object.freeze([
    "departments",
    "degrees",
    "courses",
    "exams",
    "teachers",
  ]),
  defaultRowsPerTable: Object.freeze({
    departments: 12,
    degrees: 75,
    courses: 100,
    exams: 30,
    teachers: 20,
  }),
});

export function getNodeStyle(tableName) {
  return NODE_STYLES[tableName] ?? UNKNOWN_NODE_STYLE;
}

export function getEdgeStyle(relationType) {
  return EDGE_STYLES[relationType] ?? EDGE_STYLES.foreignKey;
}

export function isJunctionTable(table) {
  const foreignKeys = table?.foreignKeys;
  if (!Array.isArray(foreignKeys) || foreignKeys.length < 2) return false;

  const foreignKeyColumns = new Set(
    foreignKeys.flatMap((foreignKey) => foreignKey.columns ?? []),
  );
  const primaryKey = table.primaryKey ?? [];

  if (primaryKey.length > 0) {
    return primaryKey.every((column) => foreignKeyColumns.has(column));
  }

  return (
    Array.isArray(table.columns) &&
    foreignKeyColumns.size === table.columns.length
  );
}
