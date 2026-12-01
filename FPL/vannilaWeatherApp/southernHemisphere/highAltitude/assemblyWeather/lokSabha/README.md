# Lok Sabha Weather

Every Lok Sabha constituency with its **current MP** and the weather at three
points: its **main town**, its **highest point** and its **lowest point**.
Linked from the [Assembly Weather](../assemblyWeather.html) home page.

Open it at [`lokSabha.html`](./lokSabha.html).

Seats are being added **zone by zone**. So far:

| Zone | States / UTs | Seats | Added |
|---|---|---|---|
| South | Andhra Pradesh 25, Karnataka 28, Kerala 20, Tamil Nadu 39, Telangana 17, Puducherry 1, Lakshadweep 1 | 131 | 2026-12-02 |

The remaining 412 seats (and Andaman & Nicobar) follow in later zones.

## Where the data came from

- **MPs, parties, alliances:** Wikipedia's [List of members of the 18th Lok
  Sabha](https://en.wikipedia.org/wiki/List_of_members_of_the_18th_Lok_Sabha),
  which is kept current: a seat shows whoever holds it now, so by-election
  winners replace the original MP (Wayanad shows Priyanka Gandhi), and a seat
  that is empty shows **Vacant**. Alliances are as that list gives them (for
  example DMK is currently listed with no alliance, so its seats count as
  Others).
- **Boundaries:** DataMeet's simplified parliamentary constituency map
  ([`india_pc_2019_simplified.geojson`](https://github.com/datameet/maps/tree/master/parliamentary-constituencies),
  CC0). The 2008 delimitation, still the one used in 2024.
- **Main town:** the coordinates on the constituency's Wikipedia article, kept
  only if they fall **inside the constituency's own boundary**; otherwise the
  namesake town's article, then OpenStreetMap, under the same test.
- **Highest and lowest point:** a grid of about 100 points laid inside each
  boundary, with each point's altitude from OpenTopoData (SRTM 90 m). The
  highest and lowest grid points are kept; points at 0 m are treated as sea and
  ignored unless every point is at sea level. So these are approximate (a
  summit between grid points can be missed), but they reliably tell a hill top
  from a valley floor.
- **Weather:** Open-Meteo, at all three points, with each point's own altitude
  passed in, so a high point's temperature is for that height rather than its
  grid cell's average.

## Files

- **`seats.json`**: one object per seat: `key` (state code + seat number, e.g.
  `KL-4`; seat numbers restart in every state), `zone`, `state`, `stateCode`,
  `no`, `constituency`, `mp`, `party`, `alliance`, `lat`/`lon`/`altitudeMeters`
  (main town), and `high` / `low` (`lat`, `lon`, `altitudeMeters`).
- **`weatherData.json`**: snapshot, `{ generatedAt, byKey }`, where each seat
  has `town`, `high` and `low` readings (`temp`, `code`, `isDay`,
  `readingAt`) plus `sunrise`, `sunset`, `dayLengthSeconds`. Refresh it with
  `node scrapeWeather.js` from this folder (a few seconds).
- **`lokSabhaWeather.js`**: the Open-Meteo fetch, shared by the page and
  `scrapeWeather.js`. ~100 points per request.
- **`lokSabha.js`**, **`lokSabha.html`**, **`lokSabha.css`**: the page. Same
  look as the assembly pages (it loads `../shared/assembly.css`), but its own
  script for the three temperatures and the national seat key.

## Using the page

- **Columns:** No. (state code + seat number), Constituency, Town Temp,
  Highest Point (temperature · altitude), Lowest Point (temperature ·
  altitude), Town Altitude, Reading Taken At, State, MP, Alliance (with party),
  Town (map link), Sunrise, Sunset, Day Length. Every column but Town sorts.
- **Get current weather** fetches every seat's three points at once. The
  **↻** after a constituency's name fetches just that seat. Each fetch keeps
  the reading it replaced, so temperatures show a green ▲ / red ▼ with the
  change since that seat's last reading (hover for the old value).
- **Filters:** alliance chips (NDA / INDIA / Others / Vacant), zone and state.
- **Phones:** cards instead of the table, a Sort picker (including the
  low–high temperature spread), and the sorted-by value shown on each card.
