import {
  GRAPH_LIMITS,
  getEdgeStyle,
  getNodeStyle,
  isJunctionTable,
  JUNCTION_LABELS,
} from "./graphConfig.js";

function assertLimit(value, name) {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} deve essere un intero maggiore o uguale a zero.`);
  }
}

function makeKey(record, columns) {
  const values = columns.map((column) => record[column]);
  if (values.some((value) => value === null || value === undefined)) return null;
  return JSON.stringify(values);
}

function makeNodeId(tableName, row, rowIndex, primaryKey) {
  const key = makeKey(row, primaryKey);
  if (key === null || primaryKey.length === 0) {
    return `${tableName}:row-${rowIndex}`;
  }

  const primaryValues = JSON.parse(key);
  const identifier =
    primaryValues.length === 1 ? String(primaryValues[0]) : key;
  return `${tableName}:${identifier}`;
}

function makeLabel(row, style, nodeId) {
  const parts = style.labelFields
    .map((field) => row[field])
    .filter((value) => value !== null && value !== undefined && value !== "")
    .map(String);

  return parts.length > 0 ? parts.join(" ") : `#${nodeId.split(":").at(-1)}`;
}

function createIndex(tableName, columns, selectedRows, nodeIds) {
  const index = new Map();
  for (let rowIndex = 0; rowIndex < selectedRows.length; rowIndex += 1) {
    const key = makeKey(selectedRows[rowIndex], columns);
    if (key !== null && !index.has(key)) {
      index.set(key, nodeIds[rowIndex]);
    }
  }
  return index;
}

function getTableRows(table) {
  if (!Array.isArray(table.rows)) {
    throw new TypeError(`La tabella "${table.name}" non contiene un array rows.`);
  }
  return table.rows;
}

export function buildGraph(tables, options = {}) {
  if (!tables || typeof tables !== "object" || Array.isArray(tables)) {
    throw new TypeError("buildGraph si aspetta le tabelle restituite da sqlLoader.");
  }

  const maxNodes = options.maxNodes ?? GRAPH_LIMITS.maxNodes;
  const maxEdges = options.maxEdges ?? GRAPH_LIMITS.maxEdges;
  const includeTables = options.includeTables ?? GRAPH_LIMITS.defaultTables;
  const rowLimits = {
    ...GRAPH_LIMITS.defaultRowsPerTable,
    ...options.rowLimits,
  };

  assertLimit(maxNodes, "maxNodes");
  assertLimit(maxEdges, "maxEdges");
  if (!Array.isArray(includeTables)) {
    throw new TypeError("includeTables deve essere un array di nomi di tabella.");
  }
  if (!options.rowLimits || typeof options.rowLimits !== "object") {
    if (options.rowLimits !== undefined) {
      throw new TypeError("rowLimits deve essere un oggetto.");
    }
  } else {
    for (const [tableName, limit] of Object.entries(options.rowLimits)) {
      assertLimit(limit, `rowLimits.${tableName}`);
    }
  }

  const uniqueTableNames = [...new Set(includeTables)];
  for (const tableName of uniqueTableNames) {
    if (!Object.hasOwn(tables, tableName)) {
      throw new RangeError(`La tabella "${tableName}" non è presente nel dump.`);
    }
  }

  const nodes = [];
  const nodesById = new Map();
  const selectedTables = new Map();

  for (const tableName of uniqueTableNames) {
    if (nodes.length >= maxNodes) break;

    const table = tables[tableName];
    if (isJunctionTable(table)) continue;

    const rows = getTableRows(table);
    const rowLimit = rowLimits[tableName] ?? maxNodes;
    const count = Math.min(rowLimit, maxNodes - nodes.length, rows.length);
    const selectedRows = rows.slice(0, count);
    const nodeIds = [];
    const style = getNodeStyle(tableName);
    const primaryKey = Array.isArray(table.primaryKey) ? table.primaryKey : [];

    for (let rowIndex = 0; rowIndex < selectedRows.length; rowIndex += 1) {
      const row = selectedRows[rowIndex];
      const id = makeNodeId(tableName, row, rowIndex, primaryKey);
      if (nodesById.has(id)) {
        throw new Error(`Identificatore duplicato nel grafo: "${id}".`);
      }

      const node = {
        id,
        table: tableName,
        label: makeLabel(row, style, id),
        color: style.color,
        shape: style.shape,
        radius: style.radius,
        data: row,
      };
      nodes.push(node);
      nodeIds.push(id);
      nodesById.set(id, node);
    }

    selectedTables.set(tableName, { table, rows: selectedRows, nodeIds });
  }

  const edges = [];
  const edgeIds = new Set();
  const indexCache = new Map();

  function getReferencedIndex(tableName, columns) {
    const cacheKey = `${tableName}:${JSON.stringify(columns)}`;
    if (indexCache.has(cacheKey)) return indexCache.get(cacheKey);

    const selected = selectedTables.get(tableName);
    if (!selected) return null;

    const index = createIndex(
      tableName,
      columns,
      selected.rows,
      selected.nodeIds,
    );
    indexCache.set(cacheKey, index);
    return index;
  }

  function addEdge(edge) {
    if (edges.length >= maxEdges || edgeIds.has(edge.id)) return false;
    edgeIds.add(edge.id);
    edges.push(edge);
    return true;
  }

  for (const [childTableName, selected] of selectedTables) {
    const foreignKeys = selected.table.foreignKeys ?? [];
    for (const foreignKey of foreignKeys) {
      if (!selectedTables.has(foreignKey.referencedTable)) continue;
      const parentIndex = getReferencedIndex(
        foreignKey.referencedTable,
        foreignKey.referencedColumns,
      );
      if (!parentIndex) continue;

      for (let rowIndex = 0; rowIndex < selected.rows.length; rowIndex += 1) {
        const row = selected.rows[rowIndex];
        const key = makeKey(row, foreignKey.columns);
        const parentId = key === null ? null : parentIndex.get(key);
        if (!parentId) continue;

        const childId = selected.nodeIds[rowIndex];
        const id = [
          "foreignKey",
          parentId,
          childId,
          foreignKey.name ?? `${foreignKey.referencedTable}.${childTableName}`,
        ].join(":");
        const style = getEdgeStyle("foreignKey");
        addEdge({
          id,
          source: parentId,
          target: childId,
          label: `${foreignKey.referencedTable} → ${childTableName}`,
          relationType: "foreignKey",
          sourceTable: foreignKey.referencedTable,
          targetTable: childTableName,
          foreignKey: foreignKey.name ?? null,
          ...style,
        });
        if (edges.length >= maxEdges) break;
      }
      if (edges.length >= maxEdges) break;
    }
    if (edges.length >= maxEdges) break;
  }

  if (edges.length < maxEdges) {
    for (const [junctionTableName, junctionTable] of Object.entries(tables)) {
      if (!isJunctionTable(junctionTable)) continue;

      const foreignKeys = junctionTable.foreignKeys;
      if (!foreignKeys.every((foreignKey) =>
        selectedTables.has(foreignKey.referencedTable),
      )) {
        continue;
      }

      const rows = getTableRows(junctionTable);
      for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        const row = rows[rowIndex];
        const endpoints = foreignKeys.map((foreignKey) => {
          const index = getReferencedIndex(
            foreignKey.referencedTable,
            foreignKey.referencedColumns,
          );
          const key = makeKey(row, foreignKey.columns);
          return {
            table: foreignKey.referencedTable,
            id: index && key !== null ? index.get(key) : null,
          };
        });

        if (endpoints.some((endpoint) => !endpoint.id)) continue;

        for (let sourceIndex = 0; sourceIndex < endpoints.length; sourceIndex += 1) {
          for (
            let targetIndex = sourceIndex + 1;
            targetIndex < endpoints.length;
            targetIndex += 1
          ) {
            const source = endpoints[sourceIndex];
            const target = endpoints[targetIndex];
            const edgeId = [
              "junction",
              junctionTableName,
              rowIndex,
              source.id,
              target.id,
            ].join(":");
            const style = getEdgeStyle("junction");
            addEdge({
              id: edgeId,
              source: source.id,
              target: target.id,
              label: JUNCTION_LABELS[junctionTableName] ?? junctionTableName,
              relationType: "junction",
              sourceTable: source.table,
              targetTable: target.table,
              associationTable: junctionTableName,
              data: row,
              ...style,
            });
            if (edges.length >= maxEdges) break;
          }
          if (edges.length >= maxEdges) break;
        }
        if (edges.length >= maxEdges) break;
      }
      if (edges.length >= maxEdges) break;
    }
  }

  return { nodes, edges };
}
