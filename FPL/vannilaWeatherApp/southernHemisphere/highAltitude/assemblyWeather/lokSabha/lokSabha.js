// Lok Sabha weather — every constituency with its current MP and the
// weather at three points: its main town, its highest point and its lowest
// point (found by sampling a grid inside the constituency's boundary).
// Seats are added zone by zone; seats.json holds whatever zones exist so far.
//
// Same table/card look as the state assembly pages (../shared/assembly.css),
// but its own script: three temperatures per seat, a national seat key
// (seat numbers restart in every state), and weather from Open-Meteo via
// lokSabhaWeather.js, which answers many points per request.

const STORAGE_KEY = "lokSabhaWeather_lastRun";
const ALLIANCES = [
  { key: "NDA", color: "#fb923c" },
  { key: "INDIA", color: "#60a5fa" },
  { key: "Others", color: "#93a4c3" },
  { key: "Vacant", color: "#4b5d80" },
];
const WMO = [
  [[0], "clear", "☀️", "🌙"],
  [[1], "mainly clear", "🌤️", "🌙"],
  [[2], "partly cloudy", "⛅", "☁️"],
  [[3], "overcast", "☁️", "☁️"],
  [[45, 48], "fog", "🌫️", "🌫️"],
  [[51, 53, 55, 56, 57], "drizzle", "🌦️", "🌧️"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "rain", "🌧️", "🌧️"],
  [[71, 73, 75, 77, 85, 86], "snow", "🌨️", "🌨️"],
  [[95, 96, 99], "thunderstorm", "⛈️", "⛈️"],
];

// ---- Helpers ----------------------------------------------------------------

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
const p2 = (n) => String(n).padStart(2, "0");
const dash = '<span class="sh-dash">&mdash;</span>';

function describe(r) {
  const row = r && WMO.find(([codes]) => codes.includes(r.code));
  return row ? { label: row[1], icon: r.isDay ? row[2] : row[3] } : { label: "", icon: "" };
}
function formatDuration(sec) {
  const s = Math.abs(sec);
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}`;
}
function formatAltitude(m) { return `${Number(m).toLocaleString("en-US")} m`; }
function formatCoord(v, isLat) {
  return `${Math.abs(v).toFixed(2)}&deg; ${isLat ? (v >= 0 ? "N" : "S") : (v >= 0 ? "E" : "W")}`;
}
function formatReadingTime(unix) {
  const d = new Date((unix + 19800) * 1000);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}
function formatAgo(unix) {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unix);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}
function mapsUrl(lat, lon) { return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`; }

// ---- State --------------------------------------------------------------------

let seats = [];
let current = { generatedAt: null, byKey: {}, prevByKey: {} };
let sortKey = "order";
let sortDir = 1;
let allianceFilter = "";
let stateFilter = "";
let zoneFilter = "";
const openCards = new Set();
const refreshing = new Set();

function saveRun() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(current)); } catch (e) { /* private mode */ } }
function loadRun() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (e) { return null; } }

const W = (s) => current.byKey[s.key] || null;
const T = (s, which) => { const w = W(s); return w && w[which] ? w[which].temp : null; };
function change(s, which) {
  const prev = current.prevByKey && current.prevByKey[s.key];
  const now = T(s, which);
  if (!prev || !prev[which] || now == null) return null;
  return Math.round((now - prev[which].temp) * 10) / 10;
}

// ---- Cells --------------------------------------------------------------------

function allianceTag(a) {
  const x = ALLIANCES.find((y) => y.key === a);
  const c = x ? x.color : "#93a4c3";
  return `<span class="ka-badge" style="color:${c};background:${c}1a">${escapeHtml(a)}</span>`;
}
function allianceCell(s) {
  return s.mp === "Vacant" ? allianceTag("Vacant") : `${allianceTag(s.alliance)}<span class="ka-party">${escapeHtml(s.party)}</span>`;
}
function changeChip(s, which) {
  const d = change(s, which);
  if (d == null) return "";
  const prev = current.prevByKey[s.key][which];
  const title = `Was ${prev.temp.toFixed(1)}°C${prev.readingAt ? ` at ${formatReadingTime(prev.readingAt)}` : ""}`;
  if (d === 0) return `<span class="sh-delta sh-delta-flat" title="${title}">&bull; no change</span>`;
  return `<span class="sh-delta ${d > 0 ? "sh-delta-up" : "sh-delta-down"}" title="${title}">${d > 0 ? "&#9650;" : "&#9660;"} ${Math.abs(d).toFixed(1)}&deg;C</span>`;
}
function tempCell(s, which, withAlt) {
  const w = W(s);
  const r = w && w[which];
  const point = which === "town" ? s : s[which];
  const alt = withAlt ? `<span class="ls-alt"> &middot; ${formatAltitude(point.altitudeMeters)}</span>` : "";
  if (!r) return withAlt ? `${dash}${alt}` : dash;
  const { label, icon } = describe(r);
  return `<span title="${escapeHtml(label)}">${icon} ${Math.round(r.temp)}&deg;C</span>${changeChip(s, which)}${alt}`;
}
function pointLink(s, which) {
  const p = which === "town" ? s : s[which];
  return `<a href="${mapsUrl(p.lat, p.lon)}" target="_blank" rel="noopener" title="Open this point in Google Maps">${formatCoord(p.lat, true)}, ${formatCoord(p.lon, false)}</a>`;
}
function readingCell(s) {
  const w = W(s);
  return w && w.town && w.town.readingAt ? `<span title="${formatAgo(w.town.readingAt)}">${formatReadingTime(w.town.readingAt)}</span>` : dash;
}
function refreshButton(s, withLabel) {
  const busy = refreshing.has(s.key);
  return `<button type="button" class="ka-row-refresh${busy ? " is-busy" : ""}" data-key="${escapeHtml(s.key)}"${busy ? " disabled" : ""}
    title="Get current weather for ${escapeHtml(s.constituency)}"><span class="ka-row-refresh-icon">&#8635;</span>${withLabel ? " Get current weather" : ""}</button>`;
}

// ---- Sorting -------------------------------------------------------------------

const SORT = {
  order: (s) => s.order,
  constituency: (s) => s.constituency.toLowerCase(),
  temp: (s) => T(s, "town"),
  change: (s) => change(s, "town"),
  high: (s) => T(s, "high"),
  low: (s) => T(s, "low"),
  spread: (s) => (T(s, "low") != null && T(s, "high") != null ? T(s, "low") - T(s, "high") : null),
  altitude: (s) => s.altitudeMeters,
  highAlt: (s) => s.high.altitudeMeters,
  lowAlt: (s) => s.low.altitudeMeters,
  readingAt: (s) => { const w = W(s); return w && w.town ? w.town.readingAt : null; },
  state: (s) => `${s.state} ${p2(s.no)}`,
  mp: (s) => (s.mp === "Vacant" ? null : s.mp.toLowerCase()),
  alliance: (s) => `${s.mp === "Vacant" ? "Vacant" : s.alliance} ${s.party || ""}`,
  sunrise: (s) => (W(s) ? W(s).sunrise : null),
  sunset: (s) => (W(s) ? W(s).sunset : null),
  dayLength: (s) => (W(s) ? W(s).dayLengthSeconds : null),
};
const MOBILE_SORT = [
  ["order", "No."], ["constituency", "Constituency"], ["temp", "Town temp"], ["change", "Temp change"],
  ["high", "Highest point temp"], ["low", "Lowest point temp"], ["spread", "Low–high temp spread"],
  ["altitude", "Town altitude"], ["highAlt", "Highest point altitude"], ["lowAlt", "Lowest point altitude"],
  ["readingAt", "Reading taken at"], ["state", "State"], ["mp", "MP"], ["alliance", "Alliance"],
  ["sunrise", "Sunrise"], ["sunset", "Sunset"], ["dayLength", "Day length"],
];

function sorted(rows) {
  const f = SORT[sortKey];
  return [...rows].sort((a, b) => {
    const va = f(a), vb = f(b);
    if (va == null && vb == null) return a.order - b.order;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (va < vb) return -sortDir;
    if (va > vb) return sortDir;
    return a.order - b.order;
  });
}

// ---- Rendering -----------------------------------------------------------------

function filtered() {
  return seats.filter((s) => (!zoneFilter || s.zone === zoneFilter)
    && (!stateFilter || s.state === stateFilter)
    && (!allianceFilter || (s.mp === "Vacant" ? "Vacant" : s.alliance) === allianceFilter));
}

function row(s) {
  const w = W(s);
  return `<tr>
    <td>${escapeHtml(s.stateCode)} ${s.no}</td>
    <td>${escapeHtml(s.constituency)} ${refreshButton(s, false)}</td>
    <td>${tempCell(s, "town", false)}</td>
    <td>${tempCell(s, "high", true)}</td>
    <td>${tempCell(s, "low", true)}</td>
    <td>${formatAltitude(s.altitudeMeters)}</td>
    <td>${readingCell(s)}</td>
    <td>${escapeHtml(s.state)}</td>
    <td>${s.mp === "Vacant" ? '<span class="sh-dash">Vacant</span>' : escapeHtml(s.mp)}</td>
    <td>${allianceCell(s)}</td>
    <td class="sh-map">${pointLink(s, "town")}</td>
    <td>${w && w.sunrise ? w.sunrise : dash}</td>
    <td>${w && w.sunset ? w.sunset : dash}</td>
    <td>${w && w.dayLengthSeconds ? formatDuration(w.dayLengthSeconds) : dash}</td>
  </tr>`;
}

function sortedValueLine(s) {
  const w = W(s);
  const v = {
    change: ["Temp change", changeChip(s, "town") || "no earlier reading"],
    high: ["Highest point", tempCell(s, "high", true)],
    low: ["Lowest point", tempCell(s, "low", true)],
    spread: ["Spread", SORT.spread(s) != null ? `${SORT.spread(s).toFixed(1)}&deg;C (${Math.round(T(s, "low"))}&deg; low vs ${Math.round(T(s, "high"))}&deg; high)` : dash],
    altitude: ["Town altitude", formatAltitude(s.altitudeMeters)],
    highAlt: ["Highest point", formatAltitude(s.high.altitudeMeters)],
    lowAlt: ["Lowest point", formatAltitude(s.low.altitudeMeters)],
    readingAt: ["Reading taken at", readingCell(s)],
    mp: ["MP", escapeHtml(s.mp)],
    sunrise: ["Sunrise", w && w.sunrise ? w.sunrise : dash],
    sunset: ["Sunset", w && w.sunset ? w.sunset : dash],
    dayLength: ["Day length", w && w.dayLengthSeconds ? formatDuration(w.dayLengthSeconds) : dash],
  }[sortKey];
  return v ? `<div class="ka-card-sorted"><span class="ka-card-sorted-label">${v[0]}</span> ${v[1]}</div>` : "";
}

function card(s) {
  const w = W(s);
  const open = openCards.has(s.key);
  const det = (label, value) => `<div class="ha-card-detail-row"><span class="ha-card-detail-label">${label}</span><span class="ha-card-detail-value">${value}</span></div>`;
  return `<div class="ha-card${open ? " ha-card-open" : ""}" data-key="${escapeHtml(s.key)}">
    <div class="ha-card-summary" role="button" tabindex="0" aria-expanded="${open}">
      <div class="ha-card-main">
        <div class="ha-card-city">${escapeHtml(s.stateCode)} ${s.no}. ${escapeHtml(s.constituency)}</div>
        <div class="ha-card-country">${escapeHtml(s.state)}</div>
        ${sortedValueLine(s)}
      </div>
      <div class="ha-card-stats">${allianceTag(s.mp === "Vacant" ? "Vacant" : s.alliance)}<span>${tempCell(s, "town", false)}</span></div>
      <span class="ha-card-caret">&#9662;</span>
    </div>
    <div class="ha-card-details">
      ${det("Highest point", tempCell(s, "high", true))}
      ${det("Lowest point", tempCell(s, "low", true))}
      ${det("Town altitude", formatAltitude(s.altitudeMeters))}
      ${det("Reading taken at", readingCell(s))}
      ${det("MP", s.mp === "Vacant" ? "Vacant" : escapeHtml(s.mp))}
      ${det("Party", s.mp === "Vacant" ? dash : `${escapeHtml(s.party)} (${escapeHtml(s.alliance)})`)}
      ${det("Town", pointLink(s, "town"))}
      ${det("Sunrise", w && w.sunrise ? w.sunrise : dash)}
      ${det("Sunset", w && w.sunset ? w.sunset : dash)}
      ${det("Day length", w && w.dayLengthSeconds ? formatDuration(w.dayLengthSeconds) : dash)}
      <div class="ha-card-detail-row">${refreshButton(s, true)}</div>
    </div>
  </div>`;
}

function render() {
  const rows = sorted(filtered());
  const body = document.getElementById("lsBody");
  body.innerHTML = rows.length ? rows.map(row).join("") : '<tr><td colspan="14" class="sh-loading">No seats match these filters.</td></tr>';
  const cards = document.getElementById("lsCards");
  cards.innerHTML = rows.length ? rows.map(card).join("") : '<p class="sh-loading">No seats match these filters.</p>';

  [body, cards].forEach((wrap) => wrap.querySelectorAll(".ka-row-refresh").forEach((b) => {
    b.addEventListener("click", () => refreshSeat(b.dataset.key));
  }));
  cards.querySelectorAll(".ha-card-summary").forEach((el) => {
    const toggle = () => {
      const c = el.closest(".ha-card"); const k = c.dataset.key;
      const now = !c.classList.contains("ha-card-open");
      c.classList.toggle("ha-card-open", now); el.setAttribute("aria-expanded", String(now));
      if (now) openCards.add(k); else openCards.delete(k);
    };
    el.addEventListener("click", toggle);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  });

  document.getElementById("lsCount").textContent = rows.length === seats.length
    ? `${seats.length} of 543 seats so far` : `${rows.length} of ${seats.length} seats shown`;
  document.querySelectorAll("th[data-sort-key]").forEach((th) => {
    const label = th.dataset.label || th.textContent.replace(/[▲▼]\s*$/u, "").trim();
    th.dataset.label = label;
    th.textContent = th.dataset.sortKey === sortKey ? `${label} ${sortDir === 1 ? "▲" : "▼"}` : label;
  });
  const sel = document.getElementById("lsSort");
  if (sel) { sel.value = sortKey; document.getElementById("lsSortDir").innerHTML = sortDir === 1 ? "&#9650; Asc" : "&#9660; Desc"; }
  renderUpdated();
}

function renderUpdated() {
  document.getElementById("lsUpdated").textContent = current.generatedAt
    ? `Weather snapshot from ${formatAgo(current.generatedAt)}`
    : "No weather snapshot yet — click Get current weather";
}

function renderFilters() {
  const counts = (key) => seats.filter((s) => (s.mp === "Vacant" ? "Vacant" : s.alliance) === key).length;
  const chips = [{ key: "", label: `All ${seats.length}` }, ...ALLIANCES.filter((a) => counts(a.key)).map((a) => ({ key: a.key, label: `${a.key} ${counts(a.key)}` }))];
  const chipsEl = document.getElementById("lsChips");
  chipsEl.innerHTML = chips.map((c) => `<button type="button" class="ka-chip${c.key === allianceFilter ? " ka-chip-active" : ""}" data-key="${c.key}">${c.label}</button>`).join("");
  chipsEl.querySelectorAll(".ka-chip").forEach((b) => b.addEventListener("click", () => {
    allianceFilter = b.dataset.key;
    chipsEl.querySelectorAll(".ka-chip").forEach((x) => x.classList.toggle("ka-chip-active", x === b));
    render();
  }));

  const zones = [...new Set(seats.map((s) => s.zone))];
  const zoneSel = document.getElementById("lsZone");
  zoneSel.innerHTML = '<option value="">All zones</option>' + zones.map((z) => `<option value="${escapeHtml(z)}">${escapeHtml(z)}</option>`).join("");
  zoneSel.addEventListener("change", () => { zoneFilter = zoneSel.value; render(); });

  const states = [...new Set(seats.map((s) => s.state))];
  const stateSel = document.getElementById("lsState");
  stateSel.innerHTML = '<option value="">All states</option>' + states.map((st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join("");
  stateSel.addEventListener("change", () => { stateFilter = stateSel.value; render(); });

  const sortSel = document.getElementById("lsSort");
  sortSel.innerHTML = MOBILE_SORT.map(([k, l]) => `<option value="${k}">Sort: ${l}</option>`).join("");
  sortSel.addEventListener("change", () => { sortKey = sortSel.value; sortDir = 1; render(); });
  document.getElementById("lsSortDir").addEventListener("click", () => { sortDir *= -1; render(); });
}

document.querySelectorAll("th[data-sort-key]").forEach((th) => th.addEventListener("click", () => {
  if (th.dataset.sortKey === sortKey) sortDir *= -1; else { sortKey = th.dataset.sortKey; sortDir = 1; }
  render();
}));

// ---- Fetching ------------------------------------------------------------------

const statusEl = document.getElementById("lsStatus");

// Keep the readings being replaced, so each temperature can show its ▲/▼.
function merge(fresh) {
  const prevByKey = { ...(current.prevByKey || {}) };
  Object.keys(fresh).forEach((k) => { if (current.byKey[k]) prevByKey[k] = current.byKey[k]; });
  return { byKey: { ...current.byKey, ...fresh }, prevByKey };
}

async function refreshSeat(key) {
  const s = seats.find((x) => x.key === key);
  if (!s || refreshing.has(key)) return;
  refreshing.add(key); render();
  try {
    const fresh = await LokSabhaWeather.fetchSeats([s], fetch);
    current = { ...current, ...merge(fresh) };
    saveRun();
    const d = change(s, "town");
    const r = fresh[key];
    statusEl.textContent = r
      ? `${s.constituency}: town ${r.town.temp.toFixed(1)}°C${d == null ? "" : d === 0 ? " (no change)" : ` (${d > 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(1)}°C)`}, high point ${Math.round(r.high.temp)}°C at ${formatAltitude(s.high.altitudeMeters)}, low point ${Math.round(r.low.temp)}°C at ${formatAltitude(s.low.altitudeMeters)}`
      : `${s.constituency}: no reading returned`;
  } catch (err) {
    statusEl.textContent = `${s.constituency}: could not get the weather (${err.message})`;
  } finally {
    refreshing.delete(key); render();
  }
}

const refreshBtn = document.getElementById("lsRefresh");
refreshBtn.addEventListener("click", async () => {
  refreshBtn.disabled = true;
  statusEl.textContent = `Fetching ${seats.length * 3} points…`;
  try {
    const fresh = await LokSabhaWeather.fetchSeats(seats, fetch);
    current = { generatedAt: Math.floor(Date.now() / 1000), ...merge(fresh) };
    saveRun();
    const missed = seats.length - Object.keys(fresh).length;
    statusEl.textContent = missed ? `${missed} seat(s) missed — kept their previous reading` : "";
  } catch (err) {
    statusEl.textContent = `Could not get the weather (${err.message})`;
  } finally {
    refreshBtn.disabled = false; render();
  }
});

// ---- Boot ----------------------------------------------------------------------

(function clock() {
  const el = document.getElementById("lsClock");
  const tick = () => { const d = new Date(Date.now() + 19800 * 1000); el.textContent = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; };
  tick(); setInterval(tick, 1000);
})();

Promise.all([
  fetch("seats.json").then((r) => { if (!r.ok) throw new Error(`seats.json ${r.status}`); return r.json(); }),
  fetch("weatherData.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
]).then(([loaded, snapshot]) => {
  seats = loaded.map((s, i) => ({ ...s, order: i }));
  const cached = loadRun();
  const snap = snapshot && snapshot.byKey ? { ...snapshot, prevByKey: {} } : current;
  // Whichever is newer: this browser's last live fetch or the committed snapshot.
  current = cached && (cached.generatedAt || 0) >= (snap.generatedAt || 0) ? { prevByKey: {}, ...cached } : snap;
  renderFilters();
  render();
}).catch((err) => {
  document.getElementById("lsBody").innerHTML = '<tr><td colspan="14" class="sh-error">Could not load seat data.</td></tr>';
  console.error(err);
});
