import React from "react";
import { getNodeStyle, GRAPH_LIMITS, isJunctionTable, NODE_STYLES } from "../graph/graphConfig.js";

function buildIncludedTables(tables, includedTables, changedTable, enabled) {
  const selectedNodes = new Set(
    includedTables.filter(
      (tableName) => tables[tableName] && !isJunctionTable(tables[tableName]),
    ),
  );
  if (enabled) selectedNodes.add(changedTable);
  else selectedNodes.delete(changedTable);

  const junctionTables = Object.entries(tables)
    .filter(
      ([, table]) =>
        isJunctionTable(table) &&
        table.foreignKeys.every((foreignKey) =>
          selectedNodes.has(foreignKey.referencedTable),
        ),
    )
    .map(([tableName]) => tableName);

  return [...selectedNodes, ...junctionTables];
}

export default function FiltersBar({
  tables,
  includeTables,
  onIncludeTablesChange,
  searchTerm,
  onSearchChange,
  nodeTypeFilter,
  onNodeTypeFilterChange,
  onReset,
}) {
  const selectableTables = Object.keys(tables).filter(
    (tableName) =>
      !GRAPH_LIMITS.defaultTables.includes(tableName) &&
      !isJunctionTable(tables[tableName]),
  );
  const nodeTypes = Object.keys(NODE_STYLES).filter((tableName) =>
    Object.hasOwn(tables, tableName),
  );
  const extraNodeTypes = Object.keys(tables).filter(
    (tableName) =>
      !nodeTypes.includes(tableName) && !isJunctionTable(tables[tableName]),
  );

  return (
    <section className="filters-bar" aria-label="Filtri del grafo">
      <label className="filter-search">
        <span className="filter-label">Ricerca</span>
        <input
          type="search"
          value={searchTerm}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Nome, campo o valore..."
          aria-label="Cerca nel grafo"
        />
      </label>

      <label className="filter-type">
        <span className="filter-label">Tipo di nodo</span>
        <select
          value={nodeTypeFilter}
          onChange={(event) => onNodeTypeFilterChange(event.target.value)}
          aria-label="Filtra per tipo di nodo"
        >
          <option value="">Tutti i tipi</option>
          {nodeTypes.map((tableName) => (
            <option key={tableName} value={tableName}>
              {getNodeStyle(tableName).label}
            </option>
          ))}
          {extraNodeTypes.map((tableName) => (
            <option key={tableName} value={tableName}>
              {tableName}
            </option>
          ))}
        </select>
      </label>

      {selectableTables.length > 0 && (
        <fieldset className="filter-extra-tables">
          <legend className="filter-label">Tabelle aggiuntive</legend>
          <div className="extra-table-toggles">
            {selectableTables.map((tableName) => {
              const style = getNodeStyle(tableName);
              const included = includeTables.includes(tableName);
              const relatedJunctions = Object.entries(tables)
                .filter(
                  ([junctionName, table]) =>
                    junctionName !== tableName &&
                    isJunctionTable(table) &&
                    table.foreignKeys.some(
                      (foreignKey) =>
                        foreignKey.referencedTable === tableName,
                    ),
                )
                .map(([junctionName]) => junctionName);

              return (
                <label className="extra-table-toggle" key={tableName}>
                  <input
                    type="checkbox"
                    checked={included}
                    onChange={(event) =>
                      onIncludeTablesChange(
                        buildIncludedTables(
                          tables,
                          includeTables,
                          tableName,
                          event.target.checked,
                        ),
                      )
                    }
                  />
                  <span className="toggle-indicator" />
                  <span className="extra-table-copy">
                    <strong>{style.label === "Altre entità" ? tableName : style.label}</strong>
                    <small>
                      {tables[tableName].rows.length.toLocaleString("it-IT")} record
                      {relatedJunctions.length > 0
                        ? ` · relazioni: ${relatedJunctions.join(", ")}`
                        : ""}
                    </small>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <button className="reset-filters" type="button" onClick={onReset}>
        Reimposta
      </button>
    </section>
  );
}
