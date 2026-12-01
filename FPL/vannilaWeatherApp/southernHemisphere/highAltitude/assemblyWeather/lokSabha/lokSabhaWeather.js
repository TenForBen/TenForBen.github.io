// Weather helpers shared by the Lok Sabha page (lokSabha.js, in the browser)
// and its snapshot script (scrapeWeather.js, in Node). Open-Meteo takes
// comma-separated latitude/longitude lists and answers with one result per
// pair, in order, so a whole zone's seats (3 points each) need only a few
// requests. `elevation` is passed per point so the temperature is for that
// point's real altitude, not the average height of its grid cell — which is
// what makes "highest point" and "lowest point" temperatures meaningful.

(function (root) {
  const BATCH = 100; // points per request; keeps the URL a sensible length
  const IST_OFFSET = "+05:30";

  function pointsOf(seat) {
    return [
      { lat: seat.lat, lon: seat.lon, elev: seat.altitudeMeters },
      { lat: seat.high.lat, lon: seat.high.lon, elev: seat.high.altitudeMeters },
      { lat: seat.low.lat, lon: seat.low.lon, elev: seat.low.altitudeMeters },
    ];
  }

  function toUnix(localIso) {
    return localIso ? Math.floor(Date.parse(localIso + IST_OFFSET) / 1000) : null;
  }

  function reading(r) {
    if (!r || !r.current) return null;
    return {
      temp: r.current.temperature_2m,
      code: r.current.weather_code,
      isDay: r.current.is_day === 1,
      readingAt: toUnix(r.current.time),
    };
  }

  async function fetchPoints(points, fetchImpl) {
    const out = [];
    for (let i = 0; i < points.length; i += BATCH) {
      const b = points.slice(i, i + BATCH);
      const url = "https://api.open-meteo.com/v1/forecast"
        + `?latitude=${b.map((p) => p.lat).join(",")}`
        + `&longitude=${b.map((p) => p.lon).join(",")}`
        + `&elevation=${b.map((p) => p.elev).join(",")}`
        + "&current=temperature_2m,weather_code,is_day&daily=sunrise,sunset&timezone=Asia%2FKolkata&forecast_days=1";
      const res = await fetchImpl(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.reason || `Request failed (${res.status})`);
      out.push(...(Array.isArray(data) ? data : [data]));
    }
    return out;
  }

  // seats -> { key: { town, high, low, sunrise, sunset, dayLengthSeconds } }
  async function fetchSeats(seats, fetchImpl) {
    const results = await fetchPoints(seats.flatMap(pointsOf), fetchImpl);
    const byKey = {};
    seats.forEach((s, i) => {
      const [town, high, low] = results.slice(i * 3, i * 3 + 3);
      if (!town || !town.current) return;
      const rise = town.daily && town.daily.sunrise[0];
      const set = town.daily && town.daily.sunset[0];
      byKey[s.key] = {
        town: reading(town),
        high: reading(high),
        low: reading(low),
        sunrise: rise ? rise.slice(11, 16) : null,
        sunset: set ? set.slice(11, 16) : null,
        dayLengthSeconds: rise && set ? toUnix(set) - toUnix(rise) : null,
      };
    });
    return byKey;
  }

  const api = { fetchSeats, pointsOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LokSabhaWeather = api;
})(typeof window !== "undefined" ? window : globalThis);
