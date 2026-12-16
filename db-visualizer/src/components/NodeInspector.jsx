import React from "react";

function formatValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function AttributeList({ values }) {
  const entries = Object.entries(values ?? {});
  if (entries.length === 0) {
    return <p className="inspector-empty">Nessun attributo disponibile.</p>;
  }

  return (
    <dl className="attribute-list">
      {entries.map(([key, value]) => (
        <div className="attribute-row" key={key}>
          <dt>{key.replaceAll("_", " ")}</dt>
          <dd>{formatValue(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function NodeInspector({
  selection,
  graph,
  onSelectionChange,
}) {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));

  if (!selection) {
    return (
      <aside className="node-inspector" aria-label="Dettagli selezione">
        <div className="inspector-kicker">Scheda entità</div>
        <h2>Archivio relazionale</h2>
        <p className="inspector-empty">
          Seleziona un nodo o un arco per consultare i dati e i collegamenti.
        </p>
        <div className="inspector-note">
          <span className="note-mark">i</span>
          <p>
            Il grafo mostra una selezione limitata di record. I dati completi
            restano disponibili nei filtri, senza sovraccaricare la vista.
          </p>
        </div>
      </aside>
    );
  }

  if (selection.type === "edge") {
    const edge = selection.item;
    const source = nodesById.get(
      typeof edge.source === "object" ? edge.source.id : edge.source,
    );
    const target = nodesById.get(
      typeof edge.target === "object" ? edge.target.id : edge.target,
    );

    return (
      <aside className="node-inspector" aria-label="Dettagli relazione">
        <div className="inspector-kicker">Relazione · {edge.relationType}</div>
        <h2>{edge.label}</h2>
        <div className="relation-endpoints">
          <div>
            <span>Da</span>
            <strong>{source?.label ?? edge.sourceTable}</strong>
            <small>{edge.sourceTable}</small>
          </div>
          <span className="relation-arrow" aria-hidden="true">
            →
          </span>
          <div>
            <span>A</span>
            <strong>{target?.label ?? edge.targetTable}</strong>
            <small>{edge.targetTable}</small>
          </div>
        </div>

        {edge.associationTable && (
          <p className="association-meta">
            Tabella ponte: <strong>{edge.associationTable}</strong>
          </p>
        )}
        {edge.foreignKey && (
          <p className="association-meta">
            Chiave esterna: <strong>{edge.foreignKey}</strong>
          </p>
        )}

        <h3>Metadati della relazione</h3>
        <AttributeList values={edge.data} />
      </aside>
    );
  }

  const node = selection.item;
  const incidentEdges = graph.edges.filter(
    (edge) =>
      (typeof edge.source === "object" ? edge.source.id : edge.source) ===
        node.id ||
      (typeof edge.target === "object" ? edge.target.id : edge.target) ===
        node.id,
  );
  const nearby = incidentEdges.map((edge) => {
    const sourceId =
      typeof edge.source === "object" ? edge.source.id : edge.source;
    const targetId =
      typeof edge.target === "object" ? edge.target.id : edge.target;
    const neighbor = nodesById.get(sourceId === node.id ? targetId : sourceId);
    return { edge, neighbor };
  });

  return (
    <aside className="node-inspector" aria-label="Dettagli nodo">
      <div className="inspector-kicker">{node.table}</div>
      <h2>{node.label}</h2>
      <p className="inspector-node-id">{node.id}</p>

      <h3>Attributi del record</h3>
      <AttributeList values={node.data} />

      <div className="nearby-heading">
        <h3>Collegamenti vicini</h3>
        <span>{nearby.length}</span>
      </div>
      {nearby.length === 0 ? (
        <p className="inspector-empty">Nessun collegamento nella selezione attuale.</p>
      ) : (
        <ul className="nearby-list">
          {nearby.slice(0, 12).map(({ edge, neighbor }) => (
            <li key={edge.id}>
              {neighbor ? (
                <button
                  type="button"
                  onClick={() =>
                    onSelectionChange({ type: "node", item: neighbor })
                  }
                >
                  <span>{edge.label}</span>
                  <strong>{neighbor.label}</strong>
                  <small>{neighbor.table}</small>
                </button>
              ) : (
                <span>{edge.label}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {nearby.length > 12 && (
        <p className="inspector-footnote">
          Mostrati 12 di {nearby.length} collegamenti.
        </p>
      )}
    </aside>
  );
}
