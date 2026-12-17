import React, { useEffect, useMemo, useState } from "react";
import FiltersBar from "./components/FiltersBar.jsx";
import GraphCanvas from "./components/GraphCanvas.jsx";
import NodeInspector from "./components/NodeInspector.jsx";
import TopNavbar from "./components/TopNavbar.jsx";
import { loadSqlDump } from "./data/sqlLoader.js";
import { buildGraph } from "./graph/buildGraph.js";
import {
  GRAPH_LIMITS,
  isJunctionTable,
} from "./graph/graphConfig.js";
import "./styles.css";

const EMPTY_GRAPH = { nodes: [], edges: [] };

function withRelatedJunctionTables(tables, nodeTables) {
  const selected = new Set(nodeTables);
  const junctions = Object.entries(tables)
    .filter(
      ([, table]) =>
        isJunctionTable(table) &&
        table.foreignKeys.every((foreignKey) =>
          selected.has(foreignKey.referencedTable),
        ),
    )
    .map(([tableName]) => tableName);
  return [...selected, ...junctions];
}

export default function App() {
  const [tables, setTables] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [includedTables, setIncludedTables] = useState([
    ...GRAPH_LIMITS.defaultTables,
  ]);
  const [searchTerm, setSearchTerm] = useState("");
  const [nodeTypeFilter, setNodeTypeFilter] = useState("");
  const [selection, setSelection] = useState(null);
  const [layoutMode, setLayoutMode] = useState("columns");
  const [edgeFilters, setEdgeFilters] = useState({
    types: ["foreignKey", "junction"],
    relations: null,
  });
  const [highlightSelection, setHighlightSelection] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [nodeLimit, setNodeLimit] = useState(250);

  useEffect(() => {
    let active = true;
    setTables(null);
    setLoadError("");

    loadSqlDump()
      .then((loadedTables) => {
        if (!active) return;
        setTables(loadedTables);
        const availableDefaults = GRAPH_LIMITS.defaultTables.filter((name) =>
          Object.hasOwn(loadedTables, name),
        );
        setIncludedTables(
          withRelatedJunctionTables(loadedTables, availableDefaults),
        );
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });

    return () => {
      active = false;
    };
  }, [retryCount]);

  const graphResult = useMemo(() => {
    if (!tables) return { graph: EMPTY_GRAPH, error: "" };

    try {
      return {
        graph: buildGraph(tables, {
          includeTables: includedTables,
          maxNodes: nodeLimit,
          maxEdges: GRAPH_LIMITS.maxEdges,
        }),
        error: "",
      };
    } catch (error) {
      return { graph: EMPTY_GRAPH, error: error.message };
    }
  }, [includedTables, nodeLimit, tables]);

  useEffect(() => {
    if (!selection) return;
    const available =
      selection.type === "node"
        ? graphResult.graph.nodes.some((node) => node.id === selection.item.id)
        : graphResult.graph.edges.some((edge) => edge.id === selection.item.id);
    if (!available) setSelection(null);
  }, [graphResult.graph, selection]);

  const isLoading = !tables && !loadError;
  const totalRows = tables
    ? Object.values(tables).reduce((total, table) => total + table.rows.length, 0)
    : 0;

  function resetFilters() {
    setSearchTerm("");
    setNodeTypeFilter("");
    if (tables) {
      const defaults = GRAPH_LIMITS.defaultTables.filter((name) =>
        Object.hasOwn(tables, name),
      );
      setIncludedTables(withRelatedJunctionTables(tables, defaults));
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="brand-mark" href="/" aria-label="University database atlas">
          <span className="brand-symbol">U</span>
          <span className="brand-copy">
            <strong>UNIVERSITY</strong>
            <small>RELATIONAL ATLAS</small>
          </span>
        </a>
        <div className="header-status">
          <span className={`status-light ${isLoading ? "is-loading" : ""}`} />
          <span>{loadError ? "Dati non disponibili" : "Archivio locale"}</span>
        </div>
      </header>

      <main>
        <section className="page-intro">
          <div>
            <p className="eyebrow">DATABASE / DB_UNIVERSITY</p>
            <h1>La rete della conoscenza</h1>
            <p className="intro-copy">
              Esplora dipartimenti, corsi e relazioni attraverso il database
              universitario.
            </p>
          </div>
          <div className="dataset-summary" aria-live="polite">
            <div>
              <strong>{tables ? Object.keys(tables).length : "—"}</strong>
              <span>tabelle</span>
            </div>
            <div>
              <strong>{tables ? totalRows.toLocaleString("it-IT") : "—"}</strong>
              <span>record nel dump</span>
            </div>
          </div>
        </section>

        {loadError ? (
          <section className="load-error" role="alert">
            <div className="error-mark">!</div>
            <div>
              <h2>Impossibile caricare il dump SQL</h2>
              <p>{loadError}</p>
            </div>
            <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
              Riprova
            </button>
          </section>
        ) : isLoading ? (
          <div className="loading-panel" role="status">
            <span className="loading-spinner" />
            <div>
              <strong>Connessione all’archivio locale</strong>
              <span>Parsing dello schema e dei record SQL…</span>
            </div>
          </div>
        ) : (
          <>
            <TopNavbar
              edges={graphResult.graph.edges}
              layoutMode={layoutMode}
              onLayoutModeChange={setLayoutMode}
              edgeFilters={edgeFilters}
              onEdgeFiltersChange={setEdgeFilters}
              highlightSelection={highlightSelection}
              onHighlightSelectionChange={setHighlightSelection}
              showLabels={showLabels}
              onShowLabelsChange={setShowLabels}
              nodeLimit={nodeLimit}
              onNodeLimitChange={setNodeLimit}
            />
            <FiltersBar
              tables={tables}
              includeTables={includedTables}
              onIncludeTablesChange={setIncludedTables}
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              nodeTypeFilter={nodeTypeFilter}
              onNodeTypeFilterChange={setNodeTypeFilter}
              onReset={resetFilters}
            />

            {graphResult.error && (
              <div className="graph-error" role="alert">
                Errore nella costruzione del grafo: {graphResult.error}
              </div>
            )}

            <section className="workspace" aria-label="Esploratore del database">
              <div className="graph-column">
                <div className="graph-panel">
                  <div className="panel-heading">
                    <div>
                      <p className="eyebrow">VISTA RELAZIONALE</p>
                      <h2>Schema interattivo</h2>
                    </div>
                    <div className="graph-counts">
                      <span>
                        <strong>{graphResult.graph.nodes.length}</strong> nodi
                      </span>
                      <span>
                        <strong>{graphResult.graph.edges.length}</strong> archi
                      </span>
                      <span className="render-cap">
                        limite {nodeLimit}
                      </span>
                    </div>
                  </div>
                  <GraphCanvas
                    graph={graphResult.graph}
                    searchTerm={searchTerm}
                    nodeTypeFilter={nodeTypeFilter}
                    selection={selection}
                    onSelectionChange={setSelection}
                    layoutMode={layoutMode}
                    edgeFilters={edgeFilters}
                    highlightSelection={highlightSelection}
                    showLabels={showLabels}
                  />
                  <div className="graph-legend" aria-label="Legenda tipi di nodo">
                    {[
                      ["departments", "Dipartimenti"],
                      ["degrees", "Corsi di laurea"],
                      ["courses", "Insegnamenti"],
                      ["exams", "Appelli"],
                      ["teachers", "Docenti"],
                    ].map(([tableName, label]) => (
                      <span key={tableName}>
                        <i className={`legend-dot legend-${tableName}`} />
                        {label}
                      </span>
                    ))}
                    {includedTables.includes("students") && (
                      <span>
                        <i className="legend-dot legend-students" />
                        Studenti
                      </span>
                    )}
                  </div>
                </div>
                <p className="data-note">
                  Vista campionata per mantenere il grafo fluido; le relazioni
                  mostrate rispettano i record inclusi e il limite di rendering.
                </p>
              </div>

              <NodeInspector
                selection={selection}
                graph={graphResult.graph}
                onSelectionChange={setSelection}
              />
            </section>
          </>
        )}
      </main>
      <footer className="app-footer">
        <span>University relational atlas</span>
        <span>Elaborazione interamente nel browser</span>
      </footer>
    </div>
  );
}
