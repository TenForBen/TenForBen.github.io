// Stadiums Visited — a Leaflet map with two layers built from the same
// stadiums.json: countries that have at least one visited stadium are
// shaded (click one for the list of stadiums in it, same interaction as
// the filmtourismus.de map this was modelled on), and every stadium also
// gets its own pin with a popup (name, club, city, note), since unlike a
// "did I watch a film set here" map, a stadium is a specific point, not
// just a country-level fact.

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

// maxZoom is set here because the clustering plugin needs one and the
// vector base map (unlike a tile layer) doesn't supply it.
const map = L.map("smMap", { worldCopyJump: true, maxZoom: 19 }).setView([48, 9], 5);

// Base maps. Real Apple Maps (MapKit JS) needs a paid Apple Developer
// account and a signed token, so the default is OpenFreeMap's "Liberty"
// style: free, no key, no usage limits, and close to the Apple look (green
// parks and forests, blue water, clean labels). It's a vector map, drawn by
// MapLibre inside Leaflet via the maplibre-gl-leaflet plugin, so the pins,
// clusters and country layer below work as before. (CARTO's free tiles were
// tried first, but they now show "API KEY REQUIRED".) The switcher (top
// right) adds Esri's street map and satellite imagery.
// Keep the vector map lined up with Leaflet's own layers when the map's
// size changes (window resize, or #smMap's flex height settling after
// start-up). The plugin's own resize handler resizes its container without
// telling MapLibre and only realigns after an animation frame, which can
// leave the base map tens of pixels off the pins and country shading. This
// replaces it on the prototype, before the layer is created, because the
// layer registers its handlers when it's added to the map.
L.MaplibreGL.prototype._resize = function () {
  const gl = this._glMap;
  if (!this._map || !gl) return;
  this._resizeContainer();
  gl.resize();
  this._update();
};

const BASE_MAPS = {
  "Map": L.maplibreGL({
    style: "https://tiles.openfreemap.org/styles/liberty",
    attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }),
  "Streets": L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  }),
  "Satellite": L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    attribution: "Tiles &copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  }),
};
BASE_MAPS["Map"].addTo(map);

// Leaflet itself only re-measures on a window resize; also watch #smMap, whose
// flex height can change after start-up (e.g. the footer re-wrapping).
if (window.ResizeObserver) {
  new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(document.getElementById("smMap"));
}
window.addEventListener("load", () => map.invalidateSize({ pan: false }));



// Pins and clusters look like Apple Photos' map: a rounded photo thumbnail
// with a pointer, and a cluster shows one of its stadiums' photos plus a
// count badge. Photos come from each stadium's `image` in stadiums.json.
const PIN_SIZE = 54;
const CLUSTER_SIZE = 64;

function photoIconHtml(stadium, count) {
  const img = stadium && stadium.image
    ? `<img src="${escapeHtml(stadium.image)}" alt="" loading="lazy" onerror="this.remove()">`
    : "";
  const badge = count ? `<span class="sm-photo-count">${count}</span>` : "";
  return `<div class="sm-photo-frame">${img}<span class="sm-photo-fallback">&#9917;</span>${badge}</div>`;
}

function photoIcon(stadium) {
  return L.divIcon({
    className: "sm-photo-pin",
    html: photoIconHtml(stadium, 0),
    iconSize: [PIN_SIZE, PIN_SIZE],
    iconAnchor: [PIN_SIZE / 2, PIN_SIZE + 8], // tip of the pointer under the photo
    popupAnchor: [0, -PIN_SIZE - 8],
  });
}

const markerCluster = L.markerClusterGroup({
  maxClusterRadius: 60,
  showCoverageOnHover: false,
  iconCreateFunction: (cluster) => {
    // The photo of the first stadium in the cluster that has one.
    const children = cluster.getAllChildMarkers();
    const withPhoto = children.find((m) => m.options.stadium && m.options.stadium.image);
    const stadium = (withPhoto || children[0]).options.stadium;
    return L.divIcon({
      className: "sm-photo-pin sm-photo-cluster",
      html: photoIconHtml(stadium, cluster.getChildCount()),
      iconSize: [CLUSTER_SIZE, CLUSTER_SIZE],
      iconAnchor: [CLUSTER_SIZE / 2, CLUSTER_SIZE + 8],
    });
  },
});

L.control.layers(BASE_MAPS, null, { position: "topright" }).addTo(map);

// Country shading: a light tint for countries with a visited stadium, so
// the base map still shows through; every other country is left untouched.
const VISITED_STYLE = {
  fillColor: "#f0b429",
  fillOpacity: 0.16,
  color: "#d99a0b",
  weight: 1,
  opacity: 0.6,
};
const UNVISITED_STYLE = {
  fillOpacity: 0,
  opacity: 0,
  weight: 0,
};

function buildCountryPopupHtml(countryName, stadiumsInCountry) {
  const items = stadiumsInCountry
    .map((s) => {
      const club = s.club ? `<span class="sm-club"> — ${escapeHtml(s.club)}</span>` : "";
      return `<li>${escapeHtml(s.name)}${club}, ${escapeHtml(s.city)}</li>`;
    })
    .join("");
  return `
    <div class="sm-popup-country">
      <h4>${escapeHtml(countryName)} — ${stadiumsInCountry.length} stadium${stadiumsInCountry.length === 1 ? "" : "s"}</h4>
      <ul>${items}</ul>
    </div>
  `;
}

function buildStadiumPopupHtml(stadium) {
  const club = stadium.club ? `<p>${escapeHtml(stadium.club)}</p>` : "";
  const note = stadium.note ? `<p><em>${escapeHtml(stadium.note)}</em></p>` : "";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${stadium.lat},${stadium.lon}`;
  return `
    <div class="sm-popup-stadium">
      ${stadium.image ? `<img class="sm-popup-photo" src="${escapeHtml(stadium.image)}" alt="" loading="lazy" onerror="this.remove()">` : ""}
      <h4>${escapeHtml(stadium.name)}</h4>
      ${club}
      <p>${escapeHtml(stadium.city)}${stadium.region ? `, ${escapeHtml(stadium.region)}` : ""}, ${escapeHtml(stadium.country)}</p>
      ${note}
      <a href="${mapsUrl}" target="_blank" rel="noopener">Open in Google Maps</a>
    </div>
  `;
}

Promise.all([
  fetch("stadiums.json").then((res) => res.json()),
  fetch("countries.geo.json").then((res) => res.json()),
])
  .then(([stadiums, countriesGeoJson]) => {
    // country name -> its stadiums, so both the shading layer and the
    // click popup can be built from one pass over the data.
    const byCountry = new Map();
    stadiums.forEach((s) => {
      if (!byCountry.has(s.country)) byCountry.set(s.country, []);
      byCountry.get(s.country).push(s);
    });

    L.geoJSON(countriesGeoJson, {
      style: (feature) => (byCountry.has(feature.properties.name) ? VISITED_STYLE : UNVISITED_STYLE),
      onEachFeature: (feature, layer) => {
        const stadiumsInCountry = byCountry.get(feature.properties.name);
        if (!stadiumsInCountry) return; // no popup for a country with nothing visited
        layer.on("click", (e) => {
          L.popup()
            .setLatLng(e.latlng)
            .setContent(buildCountryPopupHtml(feature.properties.name, stadiumsInCountry))
            .openOn(map);
        });
        layer.on("mouseover", () => layer.setStyle({ fillOpacity: 0.32 }));
        layer.on("mouseout", () => layer.setStyle({ fillOpacity: VISITED_STYLE.fillOpacity }));
      },
    }).addTo(map);

    stadiums.forEach((s) => {
      const marker = L.marker([s.lat, s.lon], { icon: photoIcon(s), stadium: s, title: s.name });
      marker.bindPopup(buildStadiumPopupHtml(s));
      markerCluster.addLayer(marker);
    });
    map.addLayer(markerCluster);

    const cityCount = new Set(stadiums.map((s) => `${s.city}|${s.country}`)).size;
    document.getElementById("smStats").textContent =
      `${stadiums.length} stadiums across ${byCountry.size} countries and ${cityCount} cities`;
  })
  .catch((err) => {
    document.getElementById("smStats").textContent = "Could not load stadium data.";
    console.error(err);
  });
