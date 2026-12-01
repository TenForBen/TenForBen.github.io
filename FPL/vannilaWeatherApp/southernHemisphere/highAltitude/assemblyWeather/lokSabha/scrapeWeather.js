// Fetches current weather for every Lok Sabha seat in seats.json — at the
// main town, the constituency's highest point and its lowest point — and
// writes weatherData.json, which the page reads at load time. Uses the same
// helper as the page (lokSabhaWeather.js), so both read weather the same way.
//
// Run from this folder: `node scrapeWeather.js` (a few seconds: Open-Meteo
// answers ~100 points per request).

const fs = require("fs");
const path = require("path");
const { fetchSeats } = require("./lokSabhaWeather.js");

const SEATS_PATH = path.join(__dirname, "seats.json");
const OUTPUT_PATH = path.join(__dirname, "weatherData.json");

async function main() {
  const seats = JSON.parse(fs.readFileSync(SEATS_PATH, "utf8"));
  const existing = fs.existsSync(OUTPUT_PATH)
    ? JSON.parse(fs.readFileSync(OUTPUT_PATH, "utf8"))
    : { generatedAt: null, byKey: {} };
  const fresh = await fetchSeats(seats, fetch);
  // Keep a seat's previous reading if this run missed it.
  const byKey = { ...existing.byKey, ...fresh };
  const missing = seats.filter((s) => !fresh[s.key]).map((s) => s.key);
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify({ generatedAt: Math.floor(Date.now() / 1000), byKey }, null, 1) + "\n");
  console.log(`Wrote ${Object.keys(fresh).length} of ${seats.length} seats to ${OUTPUT_PATH}`
    + (missing.length ? ` (missed: ${missing.join(", ")}; kept previous data)` : ""));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
