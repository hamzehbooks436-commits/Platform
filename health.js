import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import { getDatabase, ref, get, onValue, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";
import { drawHealthChart } from "./health-chart.js?v=1";

const measurements = [
  { key: "weight", name: "Weight", unit: "kg", min: .1, max: 1000, step: .1 },
  { key: "height", name: "Height", unit: "cm", min: .1, max: 300, step: .1 },
  { key: "sleepHours", name: "Sleep duration", unit: "hours", min: 0, max: 24, step: .1 },
  { key: "sleepQuality", name: "Sleep quality", unit: "/ 5", min: 1, max: 5, step: 1 },
  { key: "energy", name: "Energy", unit: "/ 5", min: 1, max: 5, step: 1 },
  { key: "mood", name: "Mood", unit: "/ 5", min: 1, max: 5, step: 1 },
  { key: "stress", name: "Stress", unit: "/ 5", min: 1, max: 5, step: 1 },
  { key: "focus", name: "Focus", unit: "/ 5", min: 1, max: 5, step: 1 },
  { key: "restingPulse", name: "Resting pulse", unit: "bpm", min: 1, max: 300, step: 1 },
  { key: "activeMinutes", name: "Physical activity", unit: "min", min: 0, max: 1440, step: 1 },
  { key: "outdoorMinutes", name: "Time outdoors", unit: "min", min: 0, max: 1440, step: 1 },
  { key: "waterCups", name: "Water", unit: "cups", min: 0, max: 100, step: .1 }
];

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const byId = id => document.getElementById(id);
const managing = new URLSearchParams(location.search).get("manage") === "1";
const monthPattern = /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/;
const dateFormat = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const valueFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const file = byId("file");
const notice = byId("notice");
const account = byId("account");
const entryForm = byId("entry-form");
const entryStatus = byId("entry-status");
const monthInput = byId("month");
const metricSelect = byId("metric");
const chart = byId("graph");
const history = byId("history");

let records = {};
let selectedUid = "";
let stopListening;
let draftRevision = 0;
let dirty = false;
let saving = false;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function formatMonth(month) {
  return dateFormat.format(new Date(month + "-01T00:00:00Z"));
}

function currentMonth() {
  const format = new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", timeZone: "Asia/Amman" });
  const parts = format.formatToParts();
  return parts.find(part => part.type === "year").value + "-" + parts.find(part => part.type === "month").value;
}

function measurementLabel(metric) {
  const unit = metric.unit === "/ 5" ? "1–5" : metric.unit;
  return metric.name + " (" + unit + ")";
}

function setUpMeasurements() {
  for (const metric of measurements) {
    metricSelect.add(new Option(measurementLabel(metric), metric.key));
    if (!managing) continue;

    const input = element("input");
    input.type = "number";
    input.name = metric.key;
    input.min = metric.min;
    input.max = metric.max;
    input.step = metric.step;
    input.inputMode = metric.step === 1 ? "numeric" : "decimal";

    const label = element("label", measurementLabel(metric));
    label.append(input);
    byId("measurements").append(label);
  }
}

function renderGraph() {
  const metric = measurements.find(item => item.key === metricSelect.value);
  const entries = Object.entries(records).sort(([a], [b]) => a.localeCompare(b));
  const count = entries.filter(([, record]) => Number.isFinite(record.metrics[metric.key])).length;
  chart.hidden = count === 0;
  if (!count) {
    byId("graph-status").textContent = "No " + metric.name.toLowerCase() + " measurements yet.";
    return;
  }

  const summary = count === 1 ? "1 month recorded" : count + " months recorded";
  chart.setAttribute("aria-label", measurementLabel(metric) + " by month. " + summary + ". See Record history for values.");
  byId("graph-status").textContent = summary + ".";
  drawHealthChart(chart, entries, metric);
}

function renderHistory() {
  const openMonths = new Set([...history.querySelectorAll("details[open]")].map(row => row.dataset.month));
  const rows = Object.entries(records).sort(([a], [b]) => b.localeCompare(a)).map(([month, record]) => {
    const details = element("details");
    details.dataset.month = month;
    details.open = openMonths.has(month);
    details.append(element("summary", formatMonth(month)));

    const list = element("dl");
    for (const metric of measurements) {
      const value = record.metrics[metric.key];
      if (!Number.isFinite(value)) continue;
      const row = element("div");
      row.append(element("dt", metric.name), element("dd", valueFormat.format(value) + " " + metric.unit));
      list.append(row);
    }
    details.append(list);

    if (managing) {
      const edit = element("button", "Edit " + formatMonth(month));
      edit.type = "button";
      edit.addEventListener("click", () => {
        if (saving) return;
        monthInput.value = month;
        loadEntry();
        monthInput.focus();
      });
      details.append(edit);
    }
    return details;
  });
  history.replaceChildren(...(rows.length ? rows : [element("p", "No monthly entries yet.")]));
}

function loadEntry(message = "") {
  const record = records[monthInput.value];
  draftRevision = record?.revision ?? 0;
  dirty = false;
  for (const metric of measurements) {
    entryForm.elements[metric.key].value = record?.metrics[metric.key] ?? "";
  }
  byId("entry-mode").textContent = record ? "Editing a saved entry." : "Adding a new entry.";
  byId("save-entry").textContent = record ? "Save changes" : "Add monthly entry";
  entryStatus.textContent = message;
}

function watchFile(uid) {
  stopListening?.();
  selectedUid = uid;
  file.hidden = true;
  chart.hidden = true;
  history.replaceChildren();
  records = {};
  dirty = false;
  entryStatus.textContent = "";

  notice.textContent = uid ? "Loading health records…" : "Choose an account to open its health records.";
  if (!uid) return;
  if (managing) monthInput.value = currentMonth();

  stopListening = onValue(ref(db, "healthRecords/" + uid), snapshot => {
    if (selectedUid !== uid) return;
    records = snapshot.val() ?? {};
    if (managing && !dirty && !saving) loadEntry();
    file.hidden = false;
    notice.textContent = "";
    renderGraph();
    renderHistory();
  }, () => {
    if (selectedUid !== uid) return;
    file.hidden = true;
    notice.textContent = "Could not load these health records. Reload the page to try again.";
  });
}

async function saveEntry(event) {
  event.preventDefault();
  if (!managing || !selectedUid || saving) return;
  const month = monthInput.value;
  if (!monthPattern.test(month) || month > currentMonth()) {
    entryStatus.textContent = "Choose the current month or an earlier month.";
    return;
  }

  const metrics = {};
  for (const metric of measurements) {
    const input = entryForm.elements[metric.key];
    if (input.value !== "") metrics[metric.key] = input.valueAsNumber;
  }
  if (!Object.keys(metrics).length) {
    entryStatus.textContent = "Enter at least one measurement.";
    return;
  }

  const uid = selectedUid;
  const revision = draftRevision;
  saving = true;
  account.disabled = true;
  byId("entry-fields").disabled = true;
  entryStatus.textContent = "Saving…";
  try {
    const result = await runTransaction(ref(db, "healthRecords/" + uid + "/" + month), current => {
      if ((current?.revision ?? 0) !== revision) return;
      return { metrics, revision: revision + 1, updatedAt: serverTimestamp() };
    }, { applyLocally: false });
    if (selectedUid !== uid) return;

    if (result.committed) {
      const saved = result.snapshot.val();
      if ((records[month]?.revision ?? 0) < saved.revision) records[month] = saved;
      renderGraph();
      renderHistory();
      loadEntry("Saved " + formatMonth(month) + ".");
    } else {
      dirty = true;
      entryStatus.textContent = "This entry changed while you were editing. Use Reset form to load the saved values.";
    }
  } catch {
    entryStatus.textContent = "Could not save the entry. Try again.";
  } finally {
    saving = false;
    account.disabled = false;
    byId("entry-fields").disabled = false;
  }
}

setUpMeasurements();
metricSelect.addEventListener("change", renderGraph);
new ResizeObserver(() => {
  if (!file.hidden && !chart.hidden) renderGraph();
}).observe(chart);

if (managing) {
  document.title = "Manage health records | Platform";
  byId("page-title").textContent = "Manage health records";
  byId("back").href = "admin.html";
  byId("back").textContent = "Administrator home";
  byId("other-view").href = "health.html";
  byId("other-view").textContent = "My health records";
  byId("privacy").textContent = "This file is visible to the account holder and Platform admins.";
  byId("editor").hidden = false;
  monthInput.max = currentMonth();

  account.addEventListener("change", () => watchFile(account.value));
  monthInput.addEventListener("change", () => loadEntry());
  byId("measurements").addEventListener("input", () => { dirty = true; });
  byId("reset-entry").addEventListener("click", () => loadEntry());
  entryForm.addEventListener("submit", saveEntry);
}

onAuthStateChanged(getAuth(app), async user => {
  stopListening?.();
  selectedUid = "";
  file.hidden = true;
  byId("account-section").hidden = true;
  if (!user) return location.replace("index.html");

  const auth = getAuth(app);
  try {
    const isAdmin = (await get(ref(db, "admins/" + user.uid))).val() === true;
    if (auth.currentUser?.uid !== user.uid) return;
    byId("other-view").hidden = !isAdmin;
    if (!managing) return watchFile(user.uid);
    if (!isAdmin) return location.replace("health.html");

    const users = (await get(ref(db, "users"))).val() ?? {};
    if (auth.currentUser?.uid !== user.uid) return;
    const accounts = Object.entries(users).map(([uid, { profile }]) => {
      const label = profile?.name && profile?.username
        ? profile.name + " (@" + profile.username + ")"
        : profile?.name || profile?.username || uid;
      return new Option(label, uid);
    }).sort((a, b) => a.text.localeCompare(b.text));
    account.replaceChildren(new Option("Choose an account", ""), ...accounts);
    byId("account-section").hidden = false;
    watchFile("");
  } catch {
    notice.textContent = "Could not open health records. Reload the page to try again.";
  }
});
