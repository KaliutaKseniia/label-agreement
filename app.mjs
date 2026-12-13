import { measureAgreement, parseDataset } from "./agreement.mjs";

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat("en");
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
const matrixGroupSize = 6;
const itemsPerPage = 4;
let items = [];
let summary;
let mode = "different";
let selectedPair = null;
let currentPage = 0;
let latestLoad = 0;

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function renderMetrics() {
  byId("count").textContent = number.format(summary.total);
  byId("label-count").textContent = `${number.format(summary.labels.length)} distinct ${summary.labels.length === 1 ? "label" : "labels"}`;
  byId("observed").textContent = percent.format(summary.observed);
  byId("match-count").textContent = `${number.format(summary.matches)} of ${number.format(summary.total)} matched`;
  byId("differences").textContent = number.format(summary.total - summary.matches);
  byId("kappa").textContent = summary.kappa === null ? "N/A" : summary.kappa.toFixed(2);
  byId("kappa-note").textContent = summary.kappa === null
    ? "Both reviewers used one label"
    : "Chance-adjusted agreement";
}

function setUpMatrixGroups() {
  const labels = summary.labels;
  const rowGroup = byId("row-group");
  const columnGroup = byId("column-group");
  rowGroup.replaceChildren();
  columnGroup.replaceChildren();
  for (let start = 0; start < labels.length; start += matrixGroupSize) {
    const end = Math.min(start + matrixGroupSize, labels.length);
    const name = `${start + 1}–${end} · ${labels[start]} … ${labels[end - 1]}`;
    rowGroup.add(new Option(name, String(start)));
    columnGroup.add(new Option(name, String(start)));
  }
  byId("matrix-controls").hidden = labels.length <= matrixGroupSize;
}

function highlightPair() {
  for (const button of byId("matrix").querySelectorAll("button:enabled")) {
    const selected = selectedPair?.a === button.dataset.a && selectedPair.b === button.dataset.b;
    button.setAttribute("aria-pressed", String(selected));
  }
}

function selectPair(a, b) {
  selectedPair = selectedPair?.a === a && selectedPair.b === b ? null : { a, b };
  currentPage = 0;
  highlightPair();
  renderItems();
  if (window.matchMedia("(max-width: 850px)").matches) byId("examples-heading").focus();
}

function renderMatrix() {
  const matrix = byId("matrix");
  matrix.replaceChildren();
  const rowStart = Number(byId("row-group").value);
  const colStart = Number(byId("column-group").value);
  const rows = summary.labels.slice(rowStart, rowStart + matrixGroupSize);
  const columns = summary.labels.slice(colStart, colStart + matrixGroupSize);
  const head = matrix.createTHead().insertRow();
  head.append(makeElement("td"));
  for (const label of columns) {
    const th = makeElement("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = matrix.createTBody();
  for (const a of rows) {
    const row = body.insertRow();
    const th = makeElement("th", a);
    th.scope = "row";
    row.append(th);
    for (const b of columns) {
      const count = summary.matrix.get(a)?.get(b) ?? 0;
      const button = makeElement("button", number.format(count), a === b ? "cell match" : "cell different");
      button.type = "button";
      button.disabled = count === 0;
      button.setAttribute("aria-label", `Reviewer A ${a}, reviewer B ${b}, ${count} ${count === 1 ? "item" : "items"}`);
      button.dataset.a = a;
      button.dataset.b = b;
      button.addEventListener("click", () => selectPair(a, b));
      row.insertCell().append(button);
    }
  }
  highlightPair();
}

function reviewerTag(reviewer, label) {
  const tag = makeElement("span", undefined, "tag");
  tag.append(makeElement("b", reviewer), document.createTextNode(label));
  return tag;
}

function reviewItem(item) {
  const entry = makeElement("li");
  const labels = makeElement("div", undefined, "labels");
  const arrow = makeElement("span", "→");
  arrow.setAttribute("aria-hidden", "true");
  labels.append(reviewerTag("A", item.a), arrow, reviewerTag("B", item.b));
  entry.append(makeElement("span", item.id, "item-id"), makeElement("p", item.text, "item-text"), labels);
  return entry;
}

function renderItems() {
  let filtered = items;
  if (selectedPair) {
    filtered = items.filter(item => item.a === selectedPair.a && item.b === selectedPair.b);
  } else if (mode === "different") {
    filtered = items.filter(item => item.a !== item.b);
  }
  const start = currentPage * itemsPerPage;
  const end = Math.min(start + itemsPerPage, filtered.length);
  const range = filtered.length === 0 ? "0 items" : `${start + 1}–${end} of ${number.format(filtered.length)}`;
  byId("items").replaceChildren(...filtered.slice(start, end).map(reviewItem));
  byId("empty").hidden = filtered.length !== 0;
  byId("page-range").textContent = range;
  byId("previous").disabled = currentPage === 0;
  byId("next").disabled = end >= filtered.length;
  byId("show-different").setAttribute("aria-pressed", String(!selectedPair && mode === "different"));
  byId("show-all").setAttribute("aria-pressed", String(!selectedPair && mode === "all"));
  byId("active-pair").hidden = !selectedPair;
  const context = selectedPair ? `A · ${selectedPair.a} → B · ${selectedPair.b}` : "";
  byId("pair-name").textContent = context;
  byId("review-status").textContent = `${context || (mode === "different" ? "Disagreements" : "All items")}. ${range}.`;
}

function showMode(nextMode) {
  mode = nextMode;
  selectedPair = null;
  currentPage = 0;
  highlightPair();
  renderItems();
}

async function loadDataset(readText, name, isSample) {
  const load = ++latestLoad;
  byId("error").hidden = true;
  try {
    const source = await readText();
    if (load !== latestLoad) return;
    const nextItems = parseDataset(source);
    const nextSummary = measureAgreement(nextItems);
    items = nextItems;
    summary = nextSummary;
    selectedPair = null;
    mode = "different";
    currentPage = 0;
    renderMetrics();
    setUpMatrixGroups();
    renderMatrix();
    renderItems();
    byId("dataset").textContent = name;
    byId("reset").hidden = isSample;
    byId("report").hidden = false;
  } catch (error) {
    if (load !== latestLoad) return;
    byId("error").textContent = `Could not load ${name}. ${error.message}`;
    byId("error").hidden = false;
    if (!summary) {
      byId("dataset").textContent = "Choose a dataset";
      byId("reset").hidden = false;
    }
  }
}

function loadSample() {
  loadDataset(async () => {
    const response = await fetch("./sample.csv");
    if (!response.ok) throw new Error(`Sample request failed (HTTP ${response.status}).`);
    return response.text();
  }, "Synthetic support tickets · sample.csv", true);
}

byId("import").addEventListener("click", () => byId("file").click());
byId("file").addEventListener("change", event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (file) loadDataset(() => file.text(), file.name, false);
});
byId("reset").addEventListener("click", loadSample);
byId("row-group").addEventListener("change", renderMatrix);
byId("column-group").addEventListener("change", renderMatrix);
byId("show-different").addEventListener("click", () => showMode("different"));
byId("show-all").addEventListener("click", () => showMode("all"));
byId("clear-pair").addEventListener("click", () => {
  showMode(mode);
  byId(mode === "different" ? "show-different" : "show-all").focus();
});
byId("previous").addEventListener("click", () => { currentPage--; renderItems(); });
byId("next").addEventListener("click", () => { currentPage++; renderItems(); });
loadSample();
