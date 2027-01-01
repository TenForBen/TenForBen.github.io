# Uttar Pradesh Assembly

All 403 seats of the **Uttar Pradesh Legislative Assembly**, in official
constituency-number order (Behat = 1 to Duddhi = 403), each with its 2022
winner and its current weather. The largest assembly here. Same page as
[Kerala Assembly](../keralaAssembly/README.md), built from the shared files in
[`../shared/`](../shared/).

Open it at [`uttarPradeshAssembly.html`](./uttarPradeshAssembly.html).

## Where the data came from

- **Seats, districts, winners, parties:** Wikipedia's [2022 Uttar Pradesh
  Legislative Assembly election](https://en.wikipedia.org/wiki/2022_Uttar_Pradesh_Legislative_Assembly_election#Results_by_constituency)
  article, "Results by constituency" table, as of 2027-01-01. BJP 255, SP
  111, Apna Dal (S) 12, RLD 8, SBSP 6, NISHAD 6, INC 2, Jansatta Dal (L) 2,
  BSP 1. (Two rows in that table have no party template; they are INC's two
  winners, Rampur Khas and Pharenda.) This is the latest UP assembly election.
- **Alliances:** pre-poll, from the same article. **NDA** (BJP, Apna Dal (S),
  NISHAD) 273; **SP+** (SP, RLD, SBSP) 125; **Others** (INC, JD(L), BSP) 5.
- **Locations:** approximate. UP has many repeated village names, so a point
  is only trusted when Wikipedia and OpenStreetMap agree within 20 km **and**
  OpenStreetMap's address names the seat's own district (274
  seats). Otherwise the candidate nearest the district's centre (within 60 km)
  was used (47 from Wikipedia, 47 from
  OpenStreetMap). That caught, for example, Majhawan (both sources pointed at
  a Majhawan in Kanpur, not Mirzapur), Katehari (one in Prayagraj, not Ambedkar
  Nagar), and Wikipedia points in Italy (Matera), France (Mant), Bangladesh
  (Ajagara) and Kashmir (Sri Nagar). 10 small towns were set by hand
  (Palia Kalan, Gola Gokarannath, Dhaurahra, Purqazi, Siwalkhas, Marhara,
  Mahmudabad, Bhagwantnagar, Akbarpur, Barhalganj for Chillupar), and
  25 seats use their district's main city: the city seats (Lucknow,
  Agra, Kanpur, Jhansi, Varanasi, Saharanpur) and a few small places neither
  source could place, all within about 25 km of it. Good enough for "what's the
  weather like there," not for drawing boundaries.
- **Altitude:** OpenTopoData (SRTM 90 m) at those coordinates.

## Files

- **`seats.json`**: the static list (`no`, `constituency`, `district`,
  `winner`, `party`, `alliance`, `lat`, `lon`, `altitudeMeters`).
- **`weatherData.json`**: generated snapshot, `{ generatedAt, byNo }`.
  Refresh it from the `assemblyWeather` folder (about 7.5 minutes):
  ```
  cd FPL/vannilaWeatherApp/southernHemisphere/highAltitude/assemblyWeather
  node shared/scrapeWeather.js uttarPradeshAssembly
  ```
- **`uttarPradeshAssembly.html`**: thin shell. Sets `window.ASSEMBLY` (storage
  key `uttarPradeshAssemblyWeather`, alliance colours) and loads the shared CSS
  and `../shared/assembly.js`.

Everything else (columns, Get current weather, the per-row ↻ with its ▲/▼
change, Compare, filters, phone sorting and cards) works exactly as on the
Kerala page; see its README.
