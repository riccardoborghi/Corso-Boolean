function splitStatements(sql) {
  const statements = [];
  let current = "";
  let quote = null;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index];
    const next = sql[index + 1];

    if (quote) {
      current += character;
      if (character === "\\" && next !== undefined) {
        current += next;
        index += 1;
      } else if (character === quote) {
        if (next === quote) {
          current += next;
          index += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      current += character;
      continue;
    }

    if (
      character === "-" &&
      next === "-" &&
      (index + 2 === sql.length || /\s/.test(sql[index + 2]))
    ) {
      while (index < sql.length && sql[index] !== "\n") index += 1;
      current += "\n";
      continue;
    }

    if (character === "#") {
      while (index < sql.length && sql[index] !== "\n") index += 1;
      current += "\n";
      continue;
    }

    if (character === "/" && next === "*") {
      const end = sql.indexOf("*/", index + 2);
      if (end === -1) throw new SyntaxError("Commento SQL non terminato.");
      current += " ";
      index = end + 1;
      continue;
    }

    if (character === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      continue;
    }

    current += character;
  }

  if (quote) throw new SyntaxError("Stringa SQL non terminata.");
  if (current.trim()) statements.push(current.trim());
  return statements;
}

function findClosingParenthesis(text, openingIndex) {
  let depth = 0;
  let quote = null;

  for (let index = openingIndex; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];

    if (quote) {
      if (character === "\\" && next !== undefined) {
        index += 1;
      } else if (character === quote) {
        if (next === quote) index += 1;
        else quote = null;
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  throw new SyntaxError("Parentesi SQL non bilanciate.");
}

function splitTopLevel(text, separator = ",") {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = null;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const next = text[index + 1];

    if (quote) {
      if (character === "\\" && next !== undefined) {
        index += 1;
      } else if (character === quote) {
        if (next === quote) index += 1;
        else quote = null;
      }
      continue;
    }

    if (character === "'" || character === '"' || character === "`") {
      quote = character;
    } else if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
    } else if (character === separator && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }

  const finalPart = text.slice(start).trim();
  if (finalPart) parts.push(finalPart);
  return parts;
}

function readIdentifier(text, start) {
  let index = start;
  while (/\s/.test(text[index] ?? "")) index += 1;

  if (text[index] === "`") {
    let value = "";
    index += 1;
    while (index < text.length) {
      if (text[index] === "`") {
        if (text[index + 1] === "`") {
          value += "`";
          index += 2;
        } else {
          return { value, end: index + 1 };
        }
      } else {
        value += text[index];
        index += 1;
      }
    }
    throw new SyntaxError("Identificatore SQL non terminato.");
  }

  const match = /^[\w$]+/.exec(text.slice(index));
  if (!match) return null;
  return { value: match[0], end: index + match[0].length };
}

function readTableName(statement, start) {
  const first = readIdentifier(statement, start);
  if (!first) return null;

  let index = first.end;
  while (/\s/.test(statement[index] ?? "")) index += 1;

  if (statement[index] === ".") {
    const second = readIdentifier(statement, index + 1);
    if (!second) throw new SyntaxError("Nome tabella SQL non valido.");
    return { name: second.value, end: second.end };
  }
  return { name: first.value, end: first.end };
}

function readStringLiteral(token) {
  const quote = token[0];
  let value = "";

  for (let index = 1; index < token.length - 1; index += 1) {
    const character = token[index];
    const next = token[index + 1];

    if (character === "\\" && index + 1 < token.length - 1) {
      index += 1;
      const escaped = token[index];
      const escapes = {
        "0": "\0",
        b: "\b",
        n: "\n",
        r: "\r",
        t: "\t",
        Z: "\x1a",
      };
      value += escapes[escaped] ?? escaped;
    } else if (character === quote && next === quote) {
      value += quote;
      index += 1;
    } else {
      value += character;
    }
  }

  return value;
}

function parseValue(token) {
  const value = token.trim();
  if (/^NULL$/i.test(value)) return null;
  if (
    (value.startsWith("'") && value.endsWith("'")) ||
    (value.startsWith('"') && value.endsWith('"'))
  ) {
    return readStringLiteral(value);
  }

  if (/^[+-]?\d+$/.test(value)) {
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : value;
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) {
    return Number(value);
  }
  return value;
}

function ensureTable(tables, name) {
  if (!tables.has(name)) {
    tables.set(name, {
      name,
      columns: [],
      rows: [],
      primaryKey: [],
      foreignKeys: [],
    });
  }
  return tables.get(name);
}

function parseCreateTable(statement, tables) {
  const prefix = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?/i.exec(statement);
  if (!prefix) return;

  const tableName = readTableName(statement, prefix[0].length);
  if (!tableName) throw new SyntaxError("Nome tabella CREATE TABLE non valido.");

  const openingIndex = statement.indexOf("(", tableName.end);
  if (openingIndex === -1) {
    throw new SyntaxError(`CREATE TABLE ${tableName.name} senza definizione colonne.`);
  }
  const closingIndex = findClosingParenthesis(statement, openingIndex);
  const table = ensureTable(tables, tableName.name);
  const definitions = splitTopLevel(
    statement.slice(openingIndex + 1, closingIndex),
  );

  for (const definition of definitions) {
    const columnMatch = /^\s*(?:`((?:``|[^`])+)`|([A-Za-z_$][\w$]*))\s+([A-Za-z][\w]*(?:\s*\([^)]*\))?)/i.exec(
      definition,
    );
    if (!columnMatch) {
      const primaryKeyMatch = /^\s*PRIMARY\s+KEY\s*\(([\s\S]*)\)/i.exec(definition);
      if (primaryKeyMatch) {
        table.primaryKey = splitTopLevel(primaryKeyMatch[1]).map((column) =>
          readIdentifier(column, 0).value,
        );
      }
      continue;
    }

    const name = (columnMatch[1] ?? columnMatch[2]).replace(/``/g, "`");
    const existing = table.columns.find((column) => column.name === name);
    const column = {
      name,
      type: columnMatch[3].trim(),
      nullable: !/\bNOT\s+NULL\b/i.test(definition),
      definition: definition.trim(),
    };
    if (existing) Object.assign(existing, column);
    else table.columns.push(column);
  }
}

function parseAlterTable(statement, tables) {
  const prefix = /^ALTER\s+TABLE\s+/i.exec(statement);
  if (!prefix) return;

  const tableName = readTableName(statement, prefix[0].length);
  if (!tableName) return;
  const table = ensureTable(tables, tableName.name);
  const alterations = statement.slice(tableName.end);

  const primaryKeyPattern = /ADD\s+(?:CONSTRAINT\s+`([^`]+)`\s+)?PRIMARY\s+KEY\s*\(([^)]*)\)/gi;
  for (const match of alterations.matchAll(primaryKeyPattern)) {
    table.primaryKey = splitTopLevel(match[2]).map(
      (column) => readIdentifier(column, 0).value,
    );
  }

  const foreignKeyPattern =
    /ADD\s+(?:CONSTRAINT\s+`([^`]+)`\s+)?FOREIGN\s+KEY\s*\(([^)]*)\)\s+REFERENCES\s+(?:(?:`[^`]+`|[\w$]+)\s*\.\s*)?(?:`([^`]+)`|([\w$]+))\s*\(([^)]*)\)/gi;
  for (const match of alterations.matchAll(foreignKeyPattern)) {
    table.foreignKeys.push({
      name: match[1] ?? null,
      columns: splitTopLevel(match[2]).map(
        (column) => readIdentifier(column, 0).value,
      ),
      referencedTable: match[3] ?? match[4],
      referencedColumns: splitTopLevel(match[5]).map(
        (column) => readIdentifier(column, 0).value,
      ),
    });
  }
}

function parseInsert(statement, tables) {
  const prefix = /^INSERT\s+INTO\s+/i.exec(statement);
  if (!prefix) return;

  const tableName = readTableName(statement, prefix[0].length);
  if (!tableName) throw new SyntaxError("Nome tabella INSERT non valido.");
  const table = ensureTable(tables, tableName.name);
  let index = tableName.end;

  while (/\s/.test(statement[index] ?? "")) index += 1;
  let insertColumns = null;
  if (statement[index] === "(") {
    const closingIndex = findClosingParenthesis(statement, index);
    insertColumns = splitTopLevel(
      statement.slice(index + 1, closingIndex),
    ).map((column) => readIdentifier(column, 0).value);
    index = closingIndex + 1;
  }

  while (/\s/.test(statement[index] ?? "")) index += 1;
  const valuesKeyword = /^VALUES\b/i.exec(statement.slice(index));
  if (!valuesKeyword) {
    throw new SyntaxError(`INSERT INTO ${tableName.name} non contiene VALUES.`);
  }
  index += valuesKeyword[0].length;

  const columnNames =
    insertColumns ?? table.columns.map((column) => column.name);
  if (columnNames.length === 0) {
    throw new SyntaxError(
      `INSERT INTO ${tableName.name} senza colonne esplicite o schema CREATE TABLE.`,
    );
  }

  for (const columnName of columnNames) {
    if (!table.columns.some((column) => column.name === columnName)) {
      table.columns.push({
        name: columnName,
        type: null,
        nullable: null,
        definition: null,
      });
    }
  }

  const values = statement.slice(index).trim();
  let cursor = 0;
  while (cursor < values.length) {
    while (/\s|,/.test(values[cursor] ?? "")) cursor += 1;
    if (cursor >= values.length) break;
    if (values[cursor] !== "(") {
      throw new SyntaxError(`Riga VALUES non valida nella tabella ${tableName.name}.`);
    }

    const closingIndex = findClosingParenthesis(values, cursor);
    const rowValues = splitTopLevel(
      values.slice(cursor + 1, closingIndex),
    ).map(parseValue);
    if (rowValues.length !== columnNames.length) {
      throw new SyntaxError(
        `La tabella ${tableName.name} dichiara ${columnNames.length} colonne ma una riga ne contiene ${rowValues.length}.`,
      );
    }

    table.rows.push(
      Object.fromEntries(
        columnNames.map((columnName, valueIndex) => [
          columnName,
          rowValues[valueIndex],
        ]),
      ),
    );
    cursor = closingIndex + 1;
  }
}

export function parseSqlDump(sqlText) {
  if (typeof sqlText !== "string") {
    throw new TypeError("Il dump SQL deve essere una stringa.");
  }

  const tables = new Map();
  for (const statement of splitStatements(sqlText)) {
    if (/^CREATE\s+TABLE\b/i.test(statement)) {
      parseCreateTable(statement, tables);
    } else if (/^INSERT\s+INTO\b/i.test(statement)) {
      parseInsert(statement, tables);
    } else if (/^ALTER\s+TABLE\b/i.test(statement)) {
      parseAlterTable(statement, tables);
    }
  }

  return Object.fromEntries(tables);
}

export async function loadSqlDump(
  url = "/db_university.sql",
  fetchImpl = fetch,
) {
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(
      `Impossibile caricare ${url}: ${response.status} ${response.statusText}`.trim(),
    );
  }

  return parseSqlDump(await response.text());
}
