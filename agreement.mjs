// Normalize physical line endings so a quoted multiline field also displays consistently.
function readCsv(source) {
  const input = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const records = [];
  let fields = [];
  let value = "";
  let quoted = false;
  let closed = false;
  let line = 1;
  let startLine = 1;

  function finishField() {
    fields.push(value);
    value = "";
    closed = false;
  }

  function finishRecord() {
    if (fields.length || value.trim() || closed) {
      finishField();
      records.push({ line: startLine, fields });
    }
    fields = [];
    value = "";
    closed = false;
  }

  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        value += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        value += char;
        if (char === "\n") line++;
      }
    } else if (char === ",") {
      finishField();
    } else if (char === "\n") {
      finishRecord();
      startLine = ++line;
    } else if (closed) {
      throw new Error(`Line ${line}: expected a comma or line break after a closing quote.`);
    } else if (char === '"') {
      if (value !== "") throw new Error(`Line ${line}: a quoted field must start with a quote.`);
      quoted = true;
    } else {
      value += char;
    }
  }

  if (quoted) throw new Error(`Line ${startLine}: a quoted field is missing its closing quote.`);
  finishRecord();
  return records;
}

export function parseDataset(source) {
  const [header, ...records] = readCsv(source);
  if (!header) throw new Error("The CSV is empty. Add a header and at least one item.");
  const names = header.fields.map(name => name.trim());
  if (names.includes("") || new Set(names).size !== names.length) {
    throw new Error("Give every CSV column a unique, non-empty name.");
  }
  const required = ["id", "text", "reviewer_a", "reviewer_b"];
  const missing = required.filter(name => !names.includes(name));
  if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(", ")}.`);
  if (!records.length) throw new Error("Add at least one item below the CSV header.");

  const indexes = required.map(name => names.indexOf(name));
  const ids = new Set();
  return records.map(({ line, fields }) => {
    if (fields.length !== names.length) {
      throw new Error(`Line ${line}: expected ${names.length} fields, found ${fields.length}.`);
    }
    const values = indexes.map(index => fields[index].trim());
    const empty = values.indexOf("");
    if (empty !== -1) throw new Error(`Line ${line}: ${required[empty]} is empty.`);
    const [id, text, a, b] = values;
    if (ids.has(id)) throw new Error(`Line ${line}: duplicate item ID “${id}”.`);
    ids.add(id);
    return { id, text, a, b };
  });
}

export function measureAgreement(items) {
  const total = items.length;
  if (!total) throw new Error("Agreement requires at least one paired item.");
  const countsA = new Map();
  const countsB = new Map();
  const matrix = new Map();
  let matches = 0;

  for (const { a, b } of items) {
    countsA.set(a, (countsA.get(a) ?? 0) + 1);
    countsB.set(b, (countsB.get(b) ?? 0) + 1);
    if (!matrix.has(a)) matrix.set(a, new Map());
    const row = matrix.get(a);
    row.set(b, (row.get(b) ?? 0) + 1);
    if (a === b) matches++;
  }

  const labels = [...new Set([...countsA.keys(), ...countsB.keys()])].sort();
  let marginalProducts = 0;
  for (const label of labels) {
    marginalProducts += (countsA.get(label) ?? 0) * (countsB.get(label) ?? 0);
  }
  // Keep the marginal products as counts until the final division.
  const denominator = total * total - marginalProducts;
  const kappa = denominator === 0 ? null : (matches * total - marginalProducts) / denominator;
  return { total, matches, observed: matches / total, kappa, labels, matrix };
}
