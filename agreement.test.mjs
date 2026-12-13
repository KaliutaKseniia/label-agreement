import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { measureAgreement, parseDataset } from "./agreement.mjs";

const header = "id,text,reviewer_a,reviewer_b\n";
const sample = readFileSync(new URL("./sample.csv", import.meta.url), "utf8");

test("the bundled review has 18 matches and six traceable disagreements", () => {
  const items = parseDataset(sample);
  const result = measureAgreement(items);
  assert.equal(result.total, 24);
  assert.equal(result.matches, 18);
  assert.equal(result.observed, 0.75);
  assert.equal(result.kappa, 2 / 3);
  assert.deepEqual(result.labels, ["Account", "Billing", "Delivery", "Returns"]);
  assert.equal(result.matrix.get("Delivery").get("Returns"), 2);
  assert.deepEqual(items.filter(item => item.a === "Delivery" && item.b === "Returns").map(item => item.id),
    ["SUP-001", "SUP-019"]);
});

test("kappa uses each reviewer's own marginal distribution", () => {
  const items = [
    ...Array(6).fill({ a: "A", b: "A" }),
    ...Array(2).fill({ a: "A", b: "B" }),
    { a: "B", b: "A" },
    { a: "B", b: "B" },
  ];
  const result = measureAgreement(items);
  assert.equal(result.observed, 0.7);
  assert.equal(result.kappa, 4 / 19);
  assert.equal(measureAgreement(items.map(({ a, b }) => ({ a: b, b: a }))).kappa, result.kappa);
});

test("systematic reversal can produce a negative kappa", () => {
  const result = measureAgreement([{ a: "A", b: "B" }, { a: "B", b: "A" }]);
  assert.equal(result.observed, 0);
  assert.equal(result.kappa, -1);
});

test("a single shared label makes kappa undefined", () => {
  const result = measureAgreement([{ a: "only", b: "only" }]);
  assert.equal(result.observed, 1);
  assert.equal(result.kappa, null);
});

test("labels used by only one reviewer remain in the matrix axes", () => {
  const result = measureAgreement([{ a: "A", b: "A" }, { a: "A", b: "B" }]);
  assert.deepEqual(result.labels, ["A", "B"]);
  assert.equal(result.observed, 0.5);
  assert.equal(result.kappa, 0);
  assert.equal(result.matrix.get("A").get("B"), 1);
});

test("empty inputs cannot produce a report", () => {
  assert.throws(() => measureAgreement([]), /at least one/);
  assert.throws(() => parseDataset("\r\n"), /CSV is empty/);
  assert.throws(() => parseDataset(header), /at least one item/);
});

test("CSV handles a BOM, reordered fields, quoted commas, newlines and escaped quotes", () => {
  const csv = '\uFEFFextra,reviewer_b,text,id,reviewer_a\r\nkeep,B,"Hello, ""team""\r\nline two",007,A\r\n';
  assert.deepEqual(parseDataset(csv), [{ id: "007", text: 'Hello, "team"\nline two', a: "A", b: "B" }]);
});

test("blank lines are skipped and labels preserve case", () => {
  const items = parseDataset(header + "\n  01  , question , Billing ,billing\n   \n");
  assert.deepEqual(items, [{ id: "01", text: "question", a: "Billing", b: "billing" }]);
  assert.equal(measureAgreement(items).matches, 0);
});

test("IDs must be unique after trimming, with a physical line number on errors", () => {
  assert.throws(() => parseDataset(header + '01,"two\nlines",A,A\n 01 ,again,B,B'), /Line 4: duplicate item ID/);
});

test("headers identify required fields unambiguously", () => {
  assert.throws(() => parseDataset("id,text,reviewer_a\n1,test,A"), /Missing CSV columns: reviewer_b/);
  assert.throws(() => parseDataset("id,text,reviewer_a,reviewer_a\n1,test,A,A"), /unique/);
  assert.throws(() => parseDataset("id,text,reviewer_a,reviewer_b,\n1,test,A,A,x"), /non-empty name/);
});

test("incomplete pairs and ragged rows are rejected", () => {
  assert.throws(() => parseDataset(header + "1,test,A,"), /Line 2: reviewer_b is empty/);
  assert.throws(() => parseDataset(header + "1,test,A"), /expected 4 fields, found 3/);
  assert.throws(() => parseDataset(header + "1,unquoted,text,A,B"), /expected 4 fields, found 5/);
});

test("malformed quoting cannot silently move text into another column", () => {
  assert.throws(() => parseDataset(header + '1,"open,A,B'), /missing its closing quote/);
  assert.throws(() => parseDataset(header + '1,bad"quote,A,B'), /quoted field must start/);
  assert.throws(() => parseDataset(header + '1,"closed"x,A,B'), /after a closing quote/);
});
