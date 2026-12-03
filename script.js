// Create the map
const map = L.map("map", { zoomSnap: 0.5 }).setView(
    [45.5019, -73.5674],
    10
);

// Add a basemap
L.tileLayer('https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png', {
  minZoom: 0,
  maxZoom: 20,
  attribution: '&copy; <a href="https://www.stadiamaps.com/" target="_blank">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// ==================================================
// SETTINGS AND SHARED VARIABLES
// ==================================================
const HEX_ZOOM = 12;         // hexagons from this zoom
const POINT_ZOOM = 15;       // individual worksites from this zoom

// Dot size grows as you zoom past POINT_ZOOM
function getPointRadius(zoom) {
    return Math.max(5, 5 + (zoom - POINT_ZOOM) * 3);   // 5 px at zoom 15, 8 at 16, 11 at 17, 14 at 18...
}

let focusedBorough = null;   // the borough in focus, or null
let greyLayer = L.layerGroup();   // greys out the other boroughs (rebuilt on each focus)              // greys out the other boroughs
let focusOutline = null;      // white outline around the borough in focus
let islandBounds = null;      // the island's outline, used to centre the map

// Linked cities (Westmount, Pointe-Claire, ...) are separate municipalities:
// the City of Montréal's worksite data doesn't cover them
const NO_DATA_COLOR = "#4a4a4a";
function isLinkedCity(feature) {
    return feature.properties.TYPE !== "Arrondissement";
}
// ==================================================
// A3: MONTH SLIDER (shared settings)
// ==================================================
const FIRST_MONTH = "2025-01";   // first month on the slider
const LAST_MONTH  = "2027-12";   // last month on the slider

// HISTORY: the current month, e.g. "2026-11" (from the visitor's computer clock)
const today = new Date();
const NOW_MONTH = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
let currentMonth = NOW_MONTH;    // the map opens on the current month

// HISTORY: limits of the data, explained under the slider
const TRACKING_START = "2026-09";   // the history starts with the Sept 25, 2026 download
const KNOWN_GAPS = {
    "2026-10": "Not tracked between Sept 25 and Nov 18, 2026, so October is undercounted."
};

let allWorksites;                // all worksites, set when the data loads
let hexGeoLayer;                 // the hexagons, so we can recolour them
let worksiteGeoLayer, worksiteData;   // the dots, so we can filter them

// HISTORY: is this worksite active in the chosen month?
// - Current month: only what the City still lists today
// - Past months: started by then and not ended yet. If the City no longer lists it,
//   it ended at the latest when we last saw it (even if its planned end is later).
function isActive(p, month) {
    const start = (p.start_date || "").slice(0, 7);   // "2026-03-15" -> "2026-03"
    if (!start || start > month) return false;

    if (month === NOW_MONTH) return p.listed !== false;

    let end = (p.end_date || "").slice(0, 7);
    if (p.listed === false && p.last_seen) {
        const seen = p.last_seen.slice(0, 7);
        if (!end || seen < end) end = seen;
    }
    return !end || month <= end;
}

// HISTORY: where a worksite stands today (for the dot style and popup)
function statusOf(p) {
    if (p.listed === false) return "ended";
    if ((p.start_date || "").slice(0, 7) > NOW_MONTH) return "planned";
    return "active";
}

// EXTENSIONS: count worksites active in a month, counting a renewed worksite once
// (a permit and its renewal can overlap by a few days)
function countActive(list, month) {
    const seen = new Set();
    list.forEach(w => {
        const p = w.properties;
        if (isActive(p, month) && passesFilters(p)) seen.add(p.chain_id || p.permit_id);
    });
    return seen.size;
}

// EXTENSIONS: "Oct 16, 2026" from "2026-10-16"
function shortDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

// "November 2026" from "2026-11"
function monthLabel(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1).toLocaleDateString("en-CA", { month: "long", year: "numeric" });
}

// Load a JSON file, and treat a missing or broken file as an error
function loadJSON(url) {
    return fetch(url).then(r => {
        if (!r.ok) throw new Error(`${url} could not load (${r.status})`);
        return r.json();
    });
}

// Tell the reader the data failed, instead of showing a blank map
function showDataError(err) {
    console.error(err);

    if (document.querySelector(".data-error")) return;   // only one message

    const box = L.DomUtil.create("div", "data-error", map.getContainer());
    box.setAttribute("role", "alert");
    box.innerHTML = `
        <strong>The construction data could not load.</strong><br>
        Check your internet connection and refresh the page.
        If it still doesn't work, the Ville de Montréal open data
        may be temporarily unavailable.
    `;

    const text = document.getElementById("month-text");
    if (text) text.textContent = "Data unavailable.";
}

// LOADING: "sketching the map..." while the island draws itself behind
const ISLAND_SKETCH = "M232,5L236,4L230,18L229,29L231,37L231,47L229,50L228,51L229,51L227,52L227,54L227,54L225,56L226,56L224,57L224,58L225,57L221,65L220,72L223,81L223,83L221,89L216,93L215,95L216,95L213,101L214,101L215,99L215,101L216,100L212,108L210,109L211,109L209,110L210,111L209,111L206,115L202,132L204,131L203,134L201,134L201,135L203,136L200,136L202,136L200,137L203,137L200,137L201,144L194,148L195,148L185,159L169,169L164,174L148,184L164,174L169,169L186,159L194,149L199,145L199,146L201,145L201,139L202,144L203,139L203,139L204,142L205,133L206,144L208,149L206,154L200,158L197,158L199,159L197,160L197,166L194,171L182,186L182,187L184,186L180,190L182,188L181,187L177,192L173,195L160,195L147,186L142,187L136,185L144,186L147,184L143,186L140,185L144,186L146,184L139,184L138,183L134,184L132,182L121,179L118,181L113,180L111,180L109,182L107,180L106,181L105,179L102,179L102,180L100,178L97,179L97,177L94,174L89,173L84,177L84,183L83,182L78,183L75,186L76,187L74,189L73,187L70,187L69,188L64,186L60,189L51,192L49,196L47,195L41,196L39,198L35,198L30,200L28,203L24,202L19,204L15,203L13,202L13,200L9,195L9,193L8,193L7,193L6,191L6,189L4,187L5,181L8,179L8,177L8,178L12,176L11,175L15,175L16,174L15,173L17,172L20,173L22,172L22,170L17,166L20,164L18,164L18,162L21,161L20,160L21,158L27,156L30,163L33,165L35,164L37,165L41,161L43,161L47,157L49,157L53,148L58,146L60,143L60,139L58,138L60,134L63,131L64,128L72,128L76,130L78,129L82,128L85,129L87,133L90,133L97,133L103,132L106,130L106,131L104,133L105,133L104,134L105,134L106,133L104,133L108,130L114,122L119,118L121,115L124,114L125,116L127,111L132,107L142,106L145,98L149,96L150,87L153,84L154,78L158,74L163,60L169,52L173,49L172,49L174,47L174,49L191,32L194,32L201,25L204,25L208,21L214,10L217,8L223,6L223,9L223,7L225,8L232,5ZM42,127L45,127L47,125L56,126L55,127L59,129L58,130L60,131L58,133L58,136L56,137L57,141L56,145L52,148L50,148L48,150L49,151L43,157L37,158L37,159L39,159L38,160L37,159L33,160L33,159L31,158L32,157L31,158L27,154L25,154L24,153L23,155L18,155L19,153L21,152L20,150L19,150L20,150L20,146L23,143L26,143L29,139L32,138L34,134L38,132L38,127L40,128L42,127Z";

const mapLoading = L.DomUtil.create("div", "map-loading", map.getContainer());
mapLoading.setAttribute("role", "status");
mapLoading.innerHTML = `
    <svg class="map-loading-island" viewBox="0 0 240 208" aria-hidden="true">
        <path d="${ISLAND_SKETCH}" pathLength="1"/>
    </svg>
    <span class="map-loading-text">sketching the map<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>
`;

let loadsLeft = 2;   // the main map data + the worksite dots
function finishLoading() {
    loadsLeft--;
    if (loadsLeft > 0) return;
    mapLoading.classList.add("is-done");               // fade out...
    setTimeout(() => mapLoading.remove(), 600);         // ...then remove it
}

// The legend now lives in the Explore tab (index.html)
const legend = { div: document.getElementById("explore-legend") };

// Fill the legend for the current zoom level
function updateLegend(level) {
    let title, rows;

    if (level === "borough") {
        title = "Worksites per km²";
        rows = [
            ["#800026", "14 or more"],
            ["#BD0026", "11 to 13"],
            ["#FC4E2A", "8 to 10"],
            ["#FD8D3C", "5 to 7"],
            ["#FED976", "Under 5"],
            ["#D9D9D9", "None"],
            [NO_DATA_COLOR, "Separate municipality (no data)"]
        ];
    } else {
        title = "Worksites per hexagon";
        rows = [
            ["#800026", "20 or more"],
            ["#BD0026", "11 to 19"],
            ["#FC4E2A", "6 to 10"],
            ["#FD8D3C", "3 to 5"],
            ["#FED976", "1 to 2"],
            ["#D9D9D9", "None"],
            [NO_DATA_COLOR, "Separate municipality (no data)"]
        ];
    }

    let focusedBorough = null;   // the borough in focus, or null
    
    let greyLayer;               // greys out the other boroughs
    let html = `<strong>${title}</strong>`;
    rows.forEach(([color, label]) => {
        html += `<div><i style="background:${color}"></i>${label}</div>`;
    });

    // At the closest zoom, also explain the dots
    if (level === "points") {
        html += `<div><i class="dot dot-active"></i>Active worksite</div>`;
        html += `<div><i class="dot dot-ended"></i>Permit ended</div>`;
             html += `<div><i class="dot dot-extended"></i>Permit renewed</div>`;
    }

    

    legend.div.innerHTML = html;

}

// Layer for the hexagons
const hexagonLayer = L.featureGroup();
let boroughFillLayer, boroughOutlineLayer;

// Load the Montréal boundary AND construction worksites
Promise.all([
    loadJSON("data/montreal_boundary.geojson"),
    loadJSON("data/worksites_history.geojson"),
    loadJSON("data/montreal_boroughs.geojson")
])
    .then(([boundaryData, worksites, boroughData]) => {

        // Use the boundary to calculate the extent
        const bbox = turf.bbox(boundaryData);

        // Create 500 m hexagons
        const hexGrid = turf.hexGrid(
            bbox,
            0.5,
            { units: "kilometers" }
        );

         // Fit the hexagons to the island:
        // - hexagons fully on land are kept whole
        // - hexagons crossing the shoreline are clipped to the borough shapes
        // - hexagons fully in the water are dropped
        const boroughBoxes = boroughData.features.map(b => turf.bbox(b));

        function boxesOverlap(a, b) {
            return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
        }

        function onLand(point, candidates) {
            return candidates.some(b => turf.booleanPointInPolygon(point, b));
        }

        const fittedHexagons = [];

        hexGrid.features.forEach(hex => {
            const hexBox = turf.bbox(hex);

            // Only test boroughs that are near this hexagon (much faster)
            const nearby = boroughData.features.filter((b, i) =>
                boxesOverlap(hexBox, boroughBoxes[i])
            );
            if (nearby.length === 0) return;   // nowhere near Montréal

            // Are all 6 corners and the center on land?
            const corners = hex.geometry.coordinates[0].slice(0, 6);
            const points = [...corners, turf.centroid(hex).geometry.coordinates];
            const landCount = points.filter(p => onLand(turf.point(p), nearby)).length;

            if (landCount === points.length) {
                fittedHexagons.push(hex);         // fully on land: keep whole
                return;
            }

            // Crosses the shoreline: clip it to the boroughs it touches
            try {
                let clipped = null;
                nearby.forEach(borough => {
                    const piece = turf.intersect(hex, borough);
                    if (!piece) return;
                    clipped = clipped ? turf.union(clipped, piece) : piece;
                });
                if (clipped) {
                    clipped.properties = { ...hex.properties };
                    fittedHexagons.push(clipped);
                }
            } catch (err) {
                // If clipping fails for one hexagon, keep it whole instead of breaking the map
                if (landCount > 0) fittedHexagons.push(hex);
            }
        });

        const montrealHexagons = turf.featureCollection(fittedHexagons);

        // Mark the hexagons whose center is in a linked city (no open data there)
        const linkedCities = boroughData.features.filter(isLinkedCity);
        montrealHexagons.features.forEach(hex => {
            const center = turf.centroid(hex);
            const city = linkedCities.find(c => turf.booleanPointInPolygon(center, c));
            hex.properties.linkedCity = city ? city.properties.NOM : null;
        });

        // Count worksites and calculate density for each borough
        allWorksites = worksites;

        boroughData.features.forEach(borough => {
            const p = borough.properties;
            p.worksiteList = worksites.features.filter(w =>
                turf.booleanPointInPolygon(w, borough)
            );
            p.areaKm2 = turf.area(borough) / 1000000;
            p.count = p.worksiteList.length;
            p.density = p.count / p.areaKm2;
        });

        // Coloured, clickable boroughs (far view)
        // Linked cities (separate municipalities) have no open construction data,
        // so they're drawn dark grey and can't be clicked
        boroughFillLayer = L.geoJSON(boroughData, {
            className: "borough-shape",
            style: feature => isLinkedCity(feature)
                ? {
                    color: "#ffffff",
                    weight: 1,
                    fillColor: NO_DATA_COLOR,
                    fillOpacity: 0.85
                }
                : {
                    color: "#ffffff",
                    weight: 1,
                    fillColor: getBoroughColor(feature.properties.density),
                    fillOpacity: 0.7
                },
            onEachFeature: (feature, layer) => {
                const p = feature.properties;

                // Linked city: hover notice only
                if (isLinkedCity(feature)) {
                    layer.bindTooltip(`
                        <strong>${p.NOM}</strong><br>
                        Separate municipality<br>
                        <em>No open construction data</em>
                    `, { sticky: true });
                    return;
                }

                // Hover: show the borough's numbers
                layer.bindTooltip(() => `
                    <strong>${p.NOM}</strong><br>
                    ${p.count} worksites<br>
                    ${p.density.toFixed(1)} per km²
                `, { sticky: true });

                // Highlight the borough under the mouse
                layer.on("mouseover", () => {
                    layer.setStyle({ fillOpacity: 0.95, weight: 3, color: "#ffffff" });
                    layer.bringToFront();   // so its border isn't hidden by neighbours
                });
                layer.on("mouseout", () => boroughFillLayer.resetStyle(layer));
                // Click: focus on this borough
                layer.on("click", () => focusOn(feature));
            }
        });

        // Thin outlines that don't block clicks (closer views)
        boroughOutlineLayer = L.geoJSON(boroughData, {
            style: { color: "#555", weight: 1, fill: false },
            interactive: false

        });

        // Covers the boroughs that are NOT in focus
        greyLayer = L.geoJSON(boroughData, {
            style: { stroke: false, fillColor: "#999", fillOpacity: 0 },
            interactive: false   
        });

                // SHOW MODE: thin white borough outlines for the night view
        showOutlineLayer = L.geoJSON(boroughData, {
            className: "show-outline",
            style: { color: "#f5f3ec", weight: 0.8, opacity: 0.55, fill: false },
            interactive: false
        });

function getBoroughColor(density) {
    if (density >= 14) return "#800026";
    if (density >= 11) return "#BD0026";
    if (density >= 8)  return "#FC4E2A";
    if (density >= 5)  return "#FD8D3C";
    if (density >= 1)  return "#FED976";
    if (density >= 0)  return "#D9D9D9";
    return "#D9D9D9";
}

 // Count worksites inside each hexagon
    montrealHexagons.features.forEach(hex => {
        hex.properties.worksiteList = worksites.features.filter(w =>
            turf.booleanPointInPolygon(w, hex)
        );
        hex.properties.project_count = hex.properties.worksiteList.length;
    });

        // Draw the hexagons with color based on # of worksites
hexGeoLayer = L.geoJSON(montrealHexagons, {
    className: "hex-shape",
    style: function(feature) {
        return {
            color: "#fff",
            weight: 0.5,
            // Color depends on # of worksites in the hexagon (dark grey = no data)
            fillColor: hexFill(feature.properties),
            fillOpacity: 0.7
        };
    },
    onEachFeature: function(feature, layer) {
        // Hexagon in a linked city: hover notice instead of a count
        if (feature.properties.linkedCity) {
            layer.bindTooltip(`
                <strong>${feature.properties.linkedCity}</strong><br>
                Separate municipality<br>
                <em>No open construction data</em>
            `, { sticky: true });
        } else {
            layer.bindPopup(() => {
                const n = feature.properties.project_count;
                return `<strong>${n} worksite${n === 1 ? "" : "s"}</strong> in this hexagon`;
            });
        }

        // If a borough is in focus and you click a hexagon in ANOTHER borough,
        // switch the focus to that borough instead of showing the popup
        layer.on("click", e => {
            if (!focusedBorough) return;
            const clicked = boroughAt(e.latlng);
            if (clicked && clicked !== focusedBorough) {
                map.closePopup();
                focusOn(clicked);
            }
        });
    }
    
}).addTo(hexagonLayer);

        islandBounds = boroughFillLayer.getBounds();
        map.fitBounds(islandBounds, { padding: [20, 20] });

                updateLayers();
        applyMonth();     // HISTORY: count and colour everything for the current month
        warmMonthCache(); // count every month in the background so playing is smooth
        buildFilterOptions();   // EXPLORE: fill the Reason and Organization dropdowns
    })
    .catch(showDataError)
    .finally(finishLoading);

function getHexColor(count) {

    if (count >= 20) return "#800026";
    if (count >= 11) return "#BD0026";
    if (count >= 6)  return "#FC4E2A";
    if (count >= 3)  return "#FD8D3C";
    if (count >= 1)  return "#FED976";
    if (count === 0) return "#D9D9D9";

    return "#FFF7BC";

}

// Fill colour for one hexagon: dark grey in linked cities, otherwise by count
function hexFill(p) {
    return p.linkedCity ? NO_DATA_COLOR : getHexColor(p.project_count);
}

// ==================================================
// WORKSITE POPUP: WHAT IT BLOCKS FOR CITIZENS
// ==================================================
// Plain-language labels for the impact codes written by scripts/update_data.py
const ROAD_LABELS = {
    closed: "Street closed",
    lane_and_parking: "Traffic lane and parking blocked",
    lane: "Traffic lane blocked",
    parking: "Parking lane blocked",
    none: "Road not affected"
};
const SIDEWALK_LABELS = {
    closed: "Sidewalk closed",
    narrowed: "Sidewalk partly blocked (a path is kept)",
    none: "Sidewalk open"
};
const BIKE_LABELS = {
    closed: "Bike path closed",
    narrowed: "Bike path partly blocked"
};

// How serious an impact is, for the coloured marker: high, medium or low
function severity(code) {
    if (code === "closed") return "high";
    if (code === "none" || !code) return "low";
    return "medium";
}

// One line: coloured marker + text
function impactLine(code, text) {
    return `<li class="impact impact-${severity(code)}">${text}</li>`;
}

// The "What it blocks" part of the popup
function impactSection(p) {
    // Older worksites or permits without details from the City
    if (!p.impact_road && !p.impact_sidewalk) {
        return `<div class="impacts-none">No details from the City on what it blocks.</div>`;
    }

    const lines = [];
    if (p.impact_road) lines.push(impactLine(p.impact_road, ROAD_LABELS[p.impact_road] || p.impact_road));
    if (p.impact_sidewalk) lines.push(impactLine(p.impact_sidewalk, SIDEWALK_LABELS[p.impact_sidewalk] || p.impact_sidewalk));
    if (BIKE_LABELS[p.impact_bike]) lines.push(impactLine(p.impact_bike, BIKE_LABELS[p.impact_bike]));
    if (p.impact_bus) lines.push(impactLine("moved", "Bus stop moved"));

    const streets = (p.impact_streets || []).map(s => `<li>${s}</li>`).join("");

    return `
        <div class="impacts-title">What it blocks</div>
        <ul class="impacts">${lines.join("")}</ul>
        ${streets ? `<div class="impacts-title">Where</div><ul class="streets">${streets}</ul>` : ""}
    `;
}

// ==================================================
// WORKSITE POPUP: the worksite's story (notebook card)
// ==================================================
// (uses DAY_MS, which is already defined further down in script.js)

// "2026-10-16" -> a Date at local midnight
function toDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
}

// The real end: the planned end, or earlier if the City stopped listing it
function realEnd(p) {
    let end = p.end_date;
    if (p.listed === false && p.last_seen && (!end || p.last_seen < end)) end = p.last_seen;
    return end;
}

// Is this the latest permit of a renewed worksite? Then its story starts at the first permit.
function isLatestRenewal(p) {
    return p.chain_type === "extended" && p.chain_size > 1 && p.chain_position === p.chain_size;
}

// Small label at the top: Active / Ended / Planned + borough
function statusChip(p) {
    const status = statusOf(p);
    const label = { active: "Active", ended: "Ended", planned: "Planned" }[status];
    return `<div class="ws-kicker">
        <span class="ws-chip ws-chip-${status}">${label}</span>
        <span>${p.borough || ""}</span>
    </div>`;
}

// The progress bar: start -> end, a dot for today,
// and for renewed worksites a tick where the first permit was supposed to end
function timelineBar(p) {
    if (!p.start_date || !p.end_date) return "";

    const renewed = isLatestRenewal(p);
    const startISO = renewed ? p.chain_start : p.start_date;
    const endISO = realEnd(p);
    const start = toDate(startISO), end = toDate(endISO), today = new Date();
    const total = Math.max(1, (end - start) / DAY_MS);
    const pct = d => Math.min(100, Math.max(0, ((d - start) / DAY_MS) / total * 100));

    const status = statusOf(p);
    const done = status === "ended" ? 100 : status === "planned" ? 0 : pct(today);

    // the words under the bar
    let note;
    if (status === "planned") note = `Starts in ${duration((start - today) / DAY_MS)}`;
    else if (status === "ended") note = `Lasted ${duration(total)}`;
    else {
        const daysLeft = (end - today) / DAY_MS;
        if (daysLeft <= -1) note = "End date reached · still listed by the City";
        else if (daysLeft <= 0) note = "Last day";
        else note = `${Math.round(done)}% done · ${duration(daysLeft)} left`;
    }

    const firstEnd = renewed && p.original_end
        ? `<span class="ws-bar-first" style="left:${pct(toDate(p.original_end))}%"
                 title="First permit was planned to end ${shortDate(p.original_end)}"></span>`
        : "";
    const todayDot = status === "active"
        ? `<span class="ws-bar-today" style="left:${done}%"></span>` : "";

    return `<div class="ws-time">
        <div class="ws-dates">
            <span>${status === "planned" ? "Starts" : "Started"} ${shortDate(startISO)}</span>
            <span>${status === "ended" ? "Ended" : "Ends"} ${shortDate(endISO)}</span>
        </div>
        <div class="ws-bar ws-bar-${status}">
            <span class="ws-bar-fill" style="width:${done}%"></span>
            ${firstEnd}${todayDot}
        </div>
        <div class="ws-bar-note">${note}</div>
    </div>`;
}

// EXTENSIONS: the renewal story, if this permit is part of a chain.
// A renewal means the street occupation continued under a new permit:
// it can be a planned next phase or a delay.
function renewalStory(p) {
    if (!p.chain_id || !(p.chain_size > 1)) return "";
    const likely = p.chain_confidence === "medium";
    const renewals = p.chain_size - 1;
    const times = `${renewals} time${renewals === 1 ? "" : "s"}`;

    // Repeated short permits (the first one was under 7 days)
    if (p.chain_type === "repeated_short") {
        return `<div class="ws-story ws-story-short">
            <div class="ws-hand">${likely ? "likely a series" : "a series"} of short permits</div>
            ${p.chain_size} short permits in a row at this spot since ${shortDate(p.chain_start)},
            by the same organization.
        </div>`;
    }

    // An earlier permit in the chain: it was followed by a new one
    if (p.chain_position < p.chain_size) {
        return `<div class="ws-story">
            <div class="ws-hand">${likely ? "likely renewed" : "renewed"} ↻</div>
            This permit ended, and a new permit continued the street occupation.
        </div>`;
    }

    // The latest permit: the whole story
    const ended = p.listed === false;
    return `<div class="ws-story">
        <div class="ws-hand">${likely ? "likely renewed" : "renewed"} ${times} ↻</div>
        The first permit was planned to end on <b>${shortDate(p.original_end)}</b>
        (the white tick on the bar). The street has been occupied
        ${ended ? "from" : "since"} ${shortDate(p.chain_start)}${ended ? ` to ${shortDate(realEnd(p))}` : ""}.
        <div class="ws-story-note">A renewal can be a planned next phase or a delay.</div>
    </div>`;
}

// EXTENSIONS: "3 days", "2 weeks", "4 months" or "1 yr 3 mo"
function duration(days) {
    days = Math.max(0, days);
    if (days < 14) return `${Math.max(1, Math.round(days))} day${Math.round(days) <= 1 ? "" : "s"}`;
    if (days < 60) return `${Math.round(days / 7)} weeks`;
    const months = Math.round(days / 30.44);
    if (months < 12) return `${months} months`;
    const y = Math.floor(months / 12), m = months % 12;
    return `${y} yr${m ? ` ${m} mo` : ""}`;
}

// Link that opens Google Street View at the worksite
function streetViewLink(latlng) {
    if (!latlng) return "";
    const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${latlng.lat.toFixed(6)},${latlng.lng.toFixed(6)}`;
    return `<a class="ws-link" href="${url}" target="_blank" rel="noopener">See the street on Street View ↗</a>`;
}

// Full popup for one worksite
function worksitePopup(p, latlng) {
    const where = [p.organization || "Organization not specified", p.occupancy].filter(Boolean).join(" · ");
    return `
        ${statusChip(p)}
        <div class="ws-title">${p.reason || "Worksite"}</div>
        <div class="ws-who">${where}</div>
        ${timelineBar(p)}
        ${renewalStory(p)}
        ${impactSection(p)}
        ${streetViewLink(latlng)}
    `;
}

// HISTORY: dot style for each status
const DOT_STYLES = {
    active:  { color: "#b35900", fillColor: "#ff8c00", fillOpacity: 0.8, weight: 1 },   // solid orange
    ended:   { color: "#888888", fillColor: "#bbbbbb", fillOpacity: 0.45, weight: 1 },  // faded grey
    planned: { color: "#ff8c00", fillColor: "#ff8c00", fillOpacity: 0, weight: 2 }      // hollow orange ring
};

// EXTENSIONS: dark red ring around worksites whose permit was renewed
const EXTENDED_RING = { color: "#800026", weight: 3 };

function dotStyle(p) {
    const style = { ...DOT_STYLES[statusOf(p)] };
    if (p.chain_type === "extended" && dotToggles.renewed) Object.assign(style, EXTENDED_RING);
    return style;
}

// Code for zoom in precise location of construction

const projectLayer = L.layerGroup();

// Load the worksites and add them as pins with popups

loadJSON("data/worksites_history.geojson")
    .then(data => {
        worksiteData = data;
        worksiteGeoLayer = L.geoJSON(data, {
            // Draw each worksite as a circle (all of them, once)
            pointToLayer: (feature, latlng) => L.circleMarker(latlng, {
                className: "worksite-dot",
                radius: getPointRadius(map.getZoom()),
                ...dotStyle(feature.properties)   // HISTORY: active / ended / planned + EXTENSIONS ring
            }),

            // Attach a popup to each circle, with the "rate the impact" panel underneath
            onEachFeature: (feature, layer) => {
                const p = feature.properties;
                layer.bindPopup(() => {
                    const div = document.createElement("div");
                    div.innerHTML = worksitePopup(p, layer.getLatLng());
                    if (window.createRatingPanel) {
                        div.appendChild(window.createRatingPanel(p.permit_id));
                    }
                    return div;
                }, { className: "ws-popup", maxWidth: 300, minWidth: 260, maxHeight: 380 });
            }
        }).addTo(projectLayer);

        allDots = worksiteGeoLayer.getLayers();   // remember every dot
        updateDots();                             // then keep only this month's
        buildShowDots(data);                      // SHOW MODE: light dots for the night view
    })
    .catch(showDataError)
    .finally(finishLoading);

    // Zoom Fuctionality Features
function updateLayers() {
    if (!boroughFillLayer) return;

    const zoom = map.getZoom();

    [boroughFillLayer, boroughOutlineLayer, hexagonLayer, projectLayer, greyLayer]
        .forEach(layer => map.removeLayer(layer));

    // SHOW MODE: the night view replaces the 3 levels while playing
    if (showMode) {
        map.addLayer(showOutlineLayer);
        if (focusOutline) map.removeLayer(focusOutline);
        legend.div.innerHTML = `
            <strong>Show mode</strong>
            <div><i class="dot dot-active"></i>One active worksite</div>
            <div style="font-size:12px;opacity:.8">Click the map or press ❚❚ to explore</div>`;
        return;
    }

    if (zoom < HEX_ZOOM && focusedBorough === null) {
        // Far, not focused: boroughs
        map.addLayer(boroughFillLayer);
        updateLegend("borough");
        

    } else if (zoom < POINT_ZOOM) {
        // Hexagons (always, when a borough is in focus)
        hexagonLayer.setStyle({ fillOpacity: 0.7, color: "#fff", weight: 0.5 });
        map.addLayer(hexagonLayer);
        if (focusedBorough) map.addLayer(greyLayer);
        map.addLayer(boroughOutlineLayer);
        updateLegend("hexagon");

    } else {
    // Close: faded hexagons + worksites
    hexagonLayer.setStyle({ fillOpacity: 0.15, color: "#555", weight: 2 });
    if (worksiteGeoLayer) worksiteGeoLayer.eachLayer(l => l.setRadius(getPointRadius(zoom)));   // NEW
    map.addLayer(hexagonLayer);
    map.addLayer(projectLayer);
    if (focusedBorough) map.addLayer(greyLayer);
       map.addLayer(boroughOutlineLayer);
    updateLegend("points");
}

    // Keep the focus outline on top of everything else
    if (focusOutline) {
        map.removeLayer(focusOutline);
        map.addLayer(focusOutline);
    }
}

map.on("zoomend", updateLayers);

// Hide the focus outline during zoom animations (the canvas stretches lines while animating)
map.on("zoomstart", () => { if (focusOutline) map.removeLayer(focusOutline); });

// Find which borough contains a clicked point (or null if none)
function boroughAt(latlng) {
    const pt = turf.point([latlng.lng, latlng.lat]);
    let found = null;
    boroughFillLayer.eachLayer(l => {
        if (turf.booleanPointInPolygon(pt, l.feature)) found = l.feature;
    });
    return found;
}

function focusOn(feature) {
    if (isLinkedCity(feature)) return;   // no data to focus on
    focusedBorough = feature;

    // Grey out every borough except this one
    greyLayer.setStyle(f => ({ fillOpacity: f === focusedBorough ? 0 : 0.6 }));


    // White outline with a dark halo around the borough in focus
    if (focusOutline) map.removeLayer(focusOutline);
    focusOutline = L.layerGroup([
        L.geoJSON(feature, {   // dark halo underneath, so the white line shows on light hexagons too
            style: { color: "#000", weight: 4, opacity: 0.45, fill: false },
            interactive: false
        }),
        L.geoJSON(feature, {   // white line on top
            style: { color: "#fff", weight: 3.5, opacity: 1, fill: false },
            interactive: false
        })
    ]);

    map.flyToBounds(L.geoJSON(feature).getBounds(), { padding: [20, 20], duration: 0.8 });
    updateFocusPanel();
    updateLayers();
    showTab("borough");   // FULL SCREEN: show the Borough tab
    if (appContainer.classList.contains("sidebar-closed")) toggleButton.click();   // open the sidebar if it's closed
}

function exitFocus() {
    focusedBorough = null;
    greyLayer.setStyle({ fillOpacity: 0 });
    if (focusOutline) map.removeLayer(focusOutline);
    focusOutline = null;
    updateFocusPanel();   // Borough tab goes back to its empty message
    if (islandBounds) map.fitBounds(islandBounds, { padding: [20, 20] });
    updateLayers();
}

// The most common value in a list, with how often it appears
function topValue(values) {
    const counts = {};
    values.forEach(v => { if (v) counts[v] = (counts[v] || 0) + 1; });
    let best = null;
    Object.entries(counts).forEach(([name, n]) => { if (!best || n > best.n) best = { name, n }; });
    return best;
}

// BOROUGH TAB: facts about the borough in focus, for the selected month
function updateFocusPanel() {
    const panel = document.getElementById("tab-borough");
    if (!panel) return;

    // No borough selected: show Montréal at a glance + all boroughs
    if (!focusedBorough) {
        if (!boroughFillLayer) {
            panel.innerHTML = `<p class="panel-empty">Loading…</p>`;
            return;
        }

        const boroughs = [];
        boroughFillLayer.eachLayer(l => { if (!isLinkedCity(l.feature)) boroughs.push(l.feature); });

        // the whole city
        const total = cachedTotal(currentMonth);
        const sumCount = boroughs.reduce((s, f) => s + f.properties.count, 0);
        const sumArea = boroughs.reduce((s, f) => s + f.properties.areaKm2, 0);
        const avg = sumArea ? sumCount / sumArea : 0;

        // busiest and quietest, by worksites per km²
        const byDensity = [...boroughs].sort((a, b) => b.properties.density - a.properties.density);
        const busiest = byDensity[0].properties;
        const quietest = byDensity[byDensity.length - 1].properties;

        // ranking, by number of worksites
        const ranked = [...boroughs].sort((a, b) => b.properties.count - a.properties.count);
        const max = ranked[0].properties.count || 1;

        panel.innerHTML = `
            <div class="hand-note">
                <svg viewBox="0 0 70 40" aria-hidden="true">
                    <path d="M66 10 C 45 4, 22 10, 8 26 M8 26 L 20 24 M8 26 L 11 14"/>
                </svg>
                <p>Pick a borough on the map</p>
                <small>or choose one from the list below.</small>
            </div>

            <h2>Montréal at a glance</h2>
            <p class="borough-eyebrow">${monthLabel(currentMonth)}${filtersActive() ? " · filtered" : ""}</p>
            <div class="borough-stats">
                <div><span class="borough-num">${total.toLocaleString("en-CA")}</span><span class="borough-unit">active worksites</span></div>
                <div><span class="borough-num">${avg.toFixed(1)}</span><span class="borough-unit">per km² on average</span></div>
            </div>
            <ul class="borough-facts">
                <li>Busiest: <strong>${busiest.NOM}</strong> (${busiest.density.toFixed(1)} per km²)</li>
                <li>Quietest: <strong>${quietest.NOM}</strong> (${quietest.density.toFixed(1)} per km²)</li>
            </ul>

            <h2>All boroughs</h2>
            <ol class="rank-list">
                ${ranked.map((f, i) => {
                    const p = f.properties;
                    return `
                    <li>
                        <button class="top-row" type="button" data-i="${i}">
                            <span class="top-rank">${i + 1}</span>
                            <span class="top-name">${p.NOM}</span>
                            <span class="top-count">${p.count}</span>
                            <span class="top-bar"><i style="width:${Math.round(p.count / max * 100)}%"></i></span>
                        </button>
                    </li>`;
                }).join("")}
            </ol>
        `;

        panel.querySelectorAll(".rank-list .top-row").forEach(btn => {
            btn.addEventListener("click", () => focusOn(ranked[Number(btn.dataset.i)]));
        });
        return;
    }

    const p = focusedBorough.properties;
    const active = p.worksiteList
        .map(w => w.properties)
        .filter(q => isActive(q, currentMonth) && passesFilters(q));

    // Rank among the boroughs, and the island average
    const all = [];
    boroughFillLayer.eachLayer(l => { if (!isLinkedCity(l.feature)) all.push(l.feature.properties); });
    all.sort((a, b) => b.count - a.count);
    const rank = all.indexOf(p) + 1;
    const islandDensity = all.reduce((s, q) => s + q.count, 0) / all.reduce((s, q) => s + q.areaKm2, 0);

    const facts = [];

    // 1. Compared to the rest of Montréal
    if (islandDensity > 0) {
        const ratio = p.density / islandDensity;
        const here = p.density.toFixed(0);
        const avg = islandDensity.toFixed(0);
        if (ratio >= 1.5) facts.push(`About <strong>${here}</strong> worksites per km², compared with ${avg} in an average part of Montréal (<strong>${Math.round(ratio)} times</strong> more)`);
        else if (ratio <= 0.67) facts.push(`About <strong>${here}</strong> worksites per km², fewer than the ${avg} in an average part of Montréal`);
        else facts.push(`About <strong>${here}</strong> worksites per km², close to the Montréal average of ${avg}`);
    }

    // 2. Who does the most work here
    const org = topValue(active.map(q => q.organization));
    if (org && active.length) {
        facts.push(`Most work here is by <strong>${org.name}</strong> (${Math.round(org.n / active.length * 100)}%)`);
    }

    // 3. Why
    const reason = topValue(active.map(q => q.reason));
    if (reason) facts.push(`Most common reason: <strong>${reason.name}</strong>`);

    // 4. Longest current permit
    const refDate = currentMonth === NOW_MONTH
        ? new Date()
        : new Date(Number(currentMonth.slice(0, 4)), Number(currentMonth.slice(5, 7)), 0);   // last day of the month
    let longest = null;
    active.forEach(q => {
        if (!q.start_date) return;
        const days = Math.floor((refDate - new Date(q.start_date)) / 86400000);
        if (!longest || days > longest.days) longest = { days, q };
    });
    if (longest && longest.days > 0) {
        facts.push(`Longest current permit: <strong>${longest.days} days</strong>${longest.q.organization ? ` (${longest.q.organization})` : ""}`);
    }

    // 5. Renewed permits
    const renewed = new Set(active.filter(q => q.chain_type === "extended").map(q => q.chain_id)).size;
    if (renewed) facts.push(`<strong>${renewed}</strong> with a renewed permit`);

    // 6. Ending this month
    const ending = active.filter(q => (q.end_date || "").slice(0, 7) === currentMonth).length;
    if (ending) facts.push(`<strong>${ending}</strong> permit${ending === 1 ? "" : "s"} end${ending === 1 ? "s" : ""} in ${monthLabel(currentMonth)}`);

    // 7. Busiest month since tracking began
    let peak = null;
    months.filter(m => m >= TRACKING_START && m <= NOW_MONTH).forEach(m => {
        const n = cachedCount(p, m);
        if (!peak || n > peak.n) peak = { m, n };
    });
    if (peak && peak.n > 0) facts.push(`Busiest month since tracking began: <strong>${monthLabel(peak.m)}</strong> (${peak.n})`);

    panel.innerHTML = `
        <p class="borough-eyebrow">#${rank} of ${all.length} boroughs · ${monthLabel(currentMonth)}</p>
        <h1 class="borough-name">${p.NOM}</h1>

        <div class="borough-stats">
            <div><span class="borough-num">${p.count}</span><span class="borough-unit">active worksites</span></div>
            <div><span class="borough-num">${p.density.toFixed(1)}</span><span class="borough-unit">per km²</span></div>
        </div>

        <h2>In this borough</h2>
        <ul class="borough-facts">${facts.map(f => `<li>${f}</li>`).join("")}</ul>

        <button id="back-button" type="button">← Back to all of Montréal</button>
        <p class="borough-hint">Click another borough to switch · Esc to exit</p>
    `;
    document.getElementById("back-button").addEventListener("click", exitFocus);
}

// Press Esc: first leave the borough, then close the full-screen map
document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (showMode) stopPlay();              // 1st: stop the show
    else if (focusedBorough) exitFocus();  // then: leave the borough
    else if (nearPlace) clearNearYou();    // then: close the search results
    else if (isMapOpen()) closeMap();      // then: close full screen
});
// Click outside Montréal (river, off-island) to leave focus mode
map.on("click", e => {
    if (focusedBorough && !boroughAt(e.latlng)) exitFocus();
});

// ==================================================
// A3: MONTH SLIDER
// ==================================================
// Slider positions: FIRST_MONTH ... LAST_MONTH (HISTORY: no "all months" position)
function buildMonths() {
    const list = [];
    let [y, m] = FIRST_MONTH.split("-").map(Number);
    while (true) {
        const key = `${y}-${String(m).padStart(2, "0")}`;
        if (key > LAST_MONTH) break;
        list.push(key);
        m++;
        if (m > 12) { m = 1; y++; }
    }
    return list;
}
const months = buildMonths();
const nowIndex = Math.max(0, months.indexOf(NOW_MONTH));   // slider position of the current month

// The slider now lives in the bottom timeline (index.html): set its range here
const monthSlider = document.getElementById("month-slider");
monthSlider.max = months.length - 1;
monthSlider.value = nowIndex;
document.getElementById("timeline-start").textContent = monthLabel(months[0]);
document.getElementById("timeline-end").textContent = monthLabel(months[months.length - 1]);

// EVENT: the reader moves the slider
document.getElementById("month-slider").addEventListener("input", e => {
    // HANDLER: remember which month they chose
    currentMonth = months[Number(e.target.value)];
    // UPDATE: recount, recolour, refilter, rewrite the text
    applyMonth();
});

// EVENT: HISTORY: back to the current month
document.getElementById("now-button").addEventListener("click", () => {
    document.getElementById("month-slider").value = nowIndex;
    currentMonth = NOW_MONTH;
    applyMonth();
});

function applyMonth() {
    if (!allWorksites) return;   // data not loaded yet

    // Boroughs: counts come from the cache, colours fade with CSS
    boroughFillLayer.eachLayer(layer => {
        const p = layer.feature.properties;
        p.count = cachedCount(p, currentMonth);
        p.density = p.count / p.areaKm2;
        boroughFillLayer.resetStyle(layer);
    });

    // Hexagons: only touch the ones whose colour actually changes
    hexGeoLayer.eachLayer(layer => {
        const p = layer.feature.properties;
        p.project_count = cachedCount(p, currentMonth);
        const fill = hexFill(p);
        if (layer.options.fillColor !== fill) layer.setStyle({ fillColor: fill });
        if (layer.isPopupOpen()) layer.getPopup().update();
    });

    updateDots();          // show / hide dots instead of rebuilding them
    updateFocusPanel();
    updateMonthText();
    updateTopBoroughs();
    renderNearYou();      // EXPLORE: refresh "Near you" for this month
}

function updateMonthText() {
    const text = document.getElementById("month-text");
    if (!allWorksites) return;

    const isNow = currentMonth === NOW_MONTH;
    const label = monthLabel(currentMonth) + (isNow ? " (now)" : "");
    const n = cachedTotal(currentMonth);

    text.innerHTML = n === 0
        ? `No active worksites in ${label}. Try another month.`
        : `<strong id="month-count">${shownCount.toLocaleString("en-CA")}</strong> worksite${n === 1 ? "" : "s"} ${isNow ? "active" : "in"} ${label}`;
    if (n > 0) tweenNumber(document.getElementById("month-count"), shownCount, n, 500);
    shownCount = n;

    document.getElementById("now-button").disabled = isNow;

    // HISTORY: explain the limits of the data for some months
    let note = "";
    if (currentMonth < TRACKING_START) {
        note = `History is tracked since ${monthLabel(TRACKING_START)}. Earlier months only show
                worksites that were still active then, so they look emptier than they were.`;
    } else if (KNOWN_GAPS[currentMonth]) {
        note = KNOWN_GAPS[currentMonth];
    } else if (currentMonth > NOW_MONTH) {
        note = "Future months only show permits already issued.";
    }
    document.getElementById("month-note").innerHTML = note;

    // FULL SCREEN: status line in the top bar
    document.getElementById("map-bar-status").textContent =
        `${n.toLocaleString("en-CA")} worksites · ${label}`;
}

// ==================================================
// SIDEBAR TOGGLE
// ==================================================
const appContainer = document.querySelector(".app-container");
const sidebar = document.querySelector(".sidebar");
const toggleButton = document.getElementById("sidebar-toggle");

toggleButton.addEventListener("click", () => {
    const closed = appContainer.classList.toggle("sidebar-closed");
    toggleButton.textContent = closed ? "‹" : "›";
});

// After the slide, let Leaflet fill the new space
sidebar.addEventListener("transitionend", () => map.invalidateSize());

// ==================================================
// PAGE 3: SMALL MAP THAT OPENS FULL SCREEN
// ==================================================
const exploreSection = document.getElementById("explore");
const mapOpenButton  = document.getElementById("map-open");
const mapCloseButton = document.getElementById("map-close");

// Leaflet needs to re-measure its box after the size changes,
// otherwise parts of the map stay grey
function refreshMapSize() {
    requestAnimationFrame(() => map.invalidateSize());
    setTimeout(() => {
        map.invalidateSize();   // again after the animation
        // re-centre on the island, unless a borough is in focus or a search is showing
        if (islandBounds && !focusedBorough && !nearPlace) {
            map.fitBounds(islandBounds, { padding: [20, 20] });
        }
    }, 300);
}

function isMapOpen() {
    return exploreSection.classList.contains("is-open");
}

function openMap() {
    exploreSection.classList.add("is-open");
    document.body.classList.add("map-open-lock");
    refreshMapSize();
    mapCloseButton.focus();
}

function closeMap() {
    stopPlay();
    exploreSection.classList.remove("is-open");
    document.body.classList.remove("map-open-lock");
    refreshMapSize();
    mapOpenButton.focus({ preventScroll: true });
}

mapOpenButton.addEventListener("click", openMap);
mapCloseButton.addEventListener("click", closeMap);

// ==================================================
// PAGE 3: TOP BOROUGHS LIST
// ==================================================
function updateTopBoroughs() {
    const list = document.getElementById("top-list");
    if (!list || !boroughFillLayer) return;

    // Boroughs only (linked cities have no data), most worksites first
    const ranked = [];
    boroughFillLayer.eachLayer(l => {
        if (!isLinkedCity(l.feature)) ranked.push(l.feature);
    });
    ranked.sort((a, b) => b.properties.count - a.properties.count);

    const top = ranked.slice(0, 5);
    const max = (top[0] && top[0].properties.count) || 1;

    list.innerHTML = top.map((f, i) => {
        const p = f.properties;
        const width = Math.round(p.count / max * 100);
        return `
            <li>
                <button class="top-row" type="button" data-i="${i}">
                    <span class="top-rank">${i + 1}</span>
                    <span class="top-name">${p.NOM}</span>
                    <span class="top-count">${p.count}</span>
                    <span class="top-bar"><i style="width:${width}%"></i></span>
                </button>
            </li>`;
    }).join("");

    // Click a borough: open the map full screen, then zoom on that borough
    list.querySelectorAll(".top-row").forEach(btn => {
        btn.addEventListener("click", () => {
            const feature = top[Number(btn.dataset.i)];
            openMap();
            setTimeout(() => focusOn(feature), 350);   // wait for the map to finish opening
        });
    });

    document.getElementById("top-note").textContent =
        `Active worksites, ${monthLabel(currentMonth)}${filtersActive() ? " · filtered" : ""}`;
}

// ==================================================
// FULL SCREEN: SIDEBAR TABS
// ==================================================
const tabButtons = document.querySelectorAll(".tab");

function showTab(name) {
    tabButtons.forEach(btn => {
        const on = btn.dataset.tab === name;
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-selected", on);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
        panel.classList.toggle("is-active", panel.id === "tab-" + name);
    });
}

tabButtons.forEach(btn => btn.addEventListener("click", () => showTab(btn.dataset.tab)));

// ==================================================
// SMOOTH MONTHS: cache, dots, counting number
// ==================================================
const monthTotals = {};
let allDots = [];
let shownCount = 0;
let dotAnimTimer = null;
let tweenFrame = null;

// Count a borough's or hexagon's worksites for a month, only once
function cachedCount(p, month) {
    if (!p.monthCounts) p.monthCounts = {};
    if (p.monthCounts[month] === undefined) p.monthCounts[month] = countActive(p.worksiteList, month);
    return p.monthCounts[month];
}

// Island total for a month, only once
function cachedTotal(month) {
    if (monthTotals[month] === undefined) monthTotals[month] = countActive(allWorksites.features, month);
    return monthTotals[month];
}

// Count every month a little at a time, without freezing the page
function warmMonthCache() {
    let i = 0;
    (function step() {
        if (i >= months.length) return;
        const m = months[i++];
        boroughFillLayer.eachLayer(l => cachedCount(l.feature.properties, m));
        hexGeoLayer.eachLayer(l => cachedCount(l.feature.properties, m));
        cachedTotal(m);
        setTimeout(step, 30);
    })();
}

// Show this month's dots and hide the others; new ones "pop" in
function updateDots() {
    if (!worksiteGeoLayer || !allDots.length) return;

    const el = map.getContainer();
    el.classList.add("animate-dots");
    clearTimeout(dotAnimTimer);
    dotAnimTimer = setTimeout(() => el.classList.remove("animate-dots"), 600);

    const radius = getPointRadius(map.getZoom());
    allDots.forEach(layer => {
        const p = layer.feature.properties;
        const on = isActive(p, currentMonth) && passesFilters(p) && dotToggles[statusOf(p)] !== false;
        const shown = worksiteGeoLayer.hasLayer(layer);
        if (on && !shown) { layer.setRadius(radius); worksiteGeoLayer.addLayer(layer); }
        else if (!on && shown) worksiteGeoLayer.removeLayer(layer);
    });
}

// Count a number up or down smoothly (like the cover page)
function tweenNumber(el, from, to, ms) {
    if (!el) return;
    cancelAnimationFrame(tweenFrame);
    const t0 = performance.now();
    const step = now => {
        const t = Math.min((now - t0) / ms, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(from + (to - from) * eased).toLocaleString("en-CA");
        if (t < 1) tweenFrame = requestAnimationFrame(step);
    };
    tweenFrame = requestAnimationFrame(step);
}

// ---------- label ----------
function showNoteFor(month) {
    if (month < TRACKING_START) return "Tracking started in September 2026, so earlier months look emptier.";
    if (KNOWN_GAPS[month]) return KNOWN_GAPS[month];
    if (month > NOW_MONTH) return "Future: only permits issued so far.";
    return "";
}

function updateShowLabel() {
    showLabel.innerHTML = `
        <div class="show-month-name">${monthLabel(currentMonth)}</div>
        <div class="show-month-note">${showNoteFor(currentMonth)}</div>`;
}

// ---------- outlines draw themselves (like the cover page) ----------
function drawOutlines() {
    showOutlineLayer.eachLayer(l => {
        const el = l.getElement();
        if (!el) return;
        el.setAttribute("pathLength", "1");
        el.classList.remove("drawing");
        void el.getBoundingClientRect();   // restart the animation
        el.classList.add("drawing");
    });
}

// ---------- entering and leaving ----------
function fadeLayersIn() {
    const el = map.getContainer();
    el.classList.add("fade-layers");
    clearTimeout(layerFadeTimer);
    layerFadeTimer = setTimeout(() => el.classList.remove("fade-layers"), 700);
}

function enterShowMode() {
    if (showMode || !showOutlineLayer) return;
    finishShowExit();   // in case we're still fading out from the last show
    showMode = true;

    const el = map.getContainer();
    el.classList.add("show-mode", "leaving-normal");   // dim the basemap, fade the colours out
    map.closePopup();

    clearTimeout(showSwitchTimer);
    showSwitchTimer = setTimeout(() => {               // after the fade: switch to the night view
        el.classList.remove("leaving-normal");
        if (!showMode) return;
        updateLayers();
        drawOutlines();
        updateShowDotSize();
        updateShowLabel();
        updateShowDots(true);
    }, 500);
}

function exitShowMode() {
    if (!showMode) return;
    showMode = false;
    clearTimeout(showSwitchTimer);
    clearShowQueue();

    const el = map.getContainer();
    el.classList.remove("show-mode", "leaving-normal");
    el.classList.add("leaving-show");   // dots and outlines fade out…
    fadeLayersIn();                      // …while the normal map fades back in
    updateLayers();

    clearTimeout(showCleanupTimer);
    showCleanupTimer = setTimeout(finishShowExit, 500);
}

function finishShowExit() {
    clearTimeout(showCleanupTimer);
    showDots.forEach(dot => {
        if (dot._leaving) { clearTimeout(dot._leaving); dot._leaving = null; }
    });
    showLayer.clearLayers();
    map.removeLayer(showLayer);
    if (showOutlineLayer) map.removeLayer(showOutlineLayer);
    map.getContainer().classList.remove("leaving-show");
}

// Clicking the map during the show: pause, then work as usual
map.on("click", e => {
    if (!showMode) return;
    stopPlay();
    const borough = boroughAt(e.latlng);
    if (borough) focusOn(borough);
});

// Pop in the month's new worksites, fade out the ones that ended
function updateShowDots() {
    showDots.forEach(dot => {
        const on = isActive(dot.feature.properties, currentMonth);
        const onMap = showLayer.hasLayer(dot);

        if (on) {
            if (!onMap) showLayer.addLayer(dot);
            else if (dot._leaving) {                  // came back before fading out
                clearTimeout(dot._leaving);
                dot._leaving = null;
                const el = dot.getElement();
                if (el) el.classList.remove("show-dot-out");
            }
        } else if (onMap && !dot._leaving) {
            const el = dot.getElement();
            if (el) el.classList.add("show-dot-out");     // fade…
            dot._leaving = setTimeout(() => {             // …then remove
                showLayer.removeLayer(dot);
                dot._leaving = null;
            }, 400);
        }
    });
}

function updateShowDotSize() {
    const r = showRadius(map.getZoom());
    showDots.forEach(dot => dot.setRadius(r));
}

// Data limits, shown under the big month label
function showNoteFor(month) {
    if (month < TRACKING_START) return "Tracking started in September 2026, so earlier months look emptier.";
    if (KNOWN_GAPS[month]) return KNOWN_GAPS[month];
    if (month > NOW_MONTH) return "Future: only permits issued so far.";
    return "";
}

function updateShowLabel() {
    showLabel.innerHTML = `
        <div class="show-month-name">${monthLabel(currentMonth)}</div>
        <div class="show-month-note">${showNoteFor(currentMonth)}</div>`;
}

// Fade the normal layers back in when leaving the show
function fadeLayersIn() {
    const el = map.getContainer();
    el.classList.add("fade-layers");
    clearTimeout(layerFadeTimer);
    layerFadeTimer = setTimeout(() => el.classList.remove("fade-layers"), 700);
}

function enterShowMode() {
    if (showMode || !showOutlineLayer) return;
    showMode = true;
    map.getContainer().classList.add("show-mode");
    map.closePopup();
    updateShowDotSize();
    updateShowDots();
    updateShowLabel();
    updateLayers();
}

function exitShowMode() {
    if (!showMode) return;
    showMode = false;
    map.getContainer().classList.remove("show-mode");
    showDots.forEach(dot => {
        if (dot._leaving) { clearTimeout(dot._leaving); dot._leaving = null; }
    });
    showLayer.clearLayers();
    map.removeLayer(showLayer);
    map.removeLayer(showOutlineLayer);
    fadeLayersIn();
    updateLayers();   // back to boroughs / hexagons / worksites for this zoom
}

// Clicking the map during the show: pause, then work as usual
map.on("click", e => {
    if (!showMode) return;
    stopPlay();
    const borough = boroughAt(e.latlng);
    if (borough) focusOn(borough);
});

// ==================================================
// PLAY + SHOW MODE (smooth, one worksite at a time)
// ==================================================
const SHOW_SPEED = 30;        // days per second (30 ≈ one month per second)
const FILL_IN_MS = 1200;      // how long the first dots take to sprinkle in
const POP_MS = 380;           // pop-in time for each worksite
const FADE_MS = 450;          // fade-out time when a worksite ends
const DAY_MS = 24 * 60 * 60 * 1000;

const playButton = document.getElementById("play-button");
let playing = false;
let showMode = false;
let showOutlineLayer = null;
let layerFadeTimer = null;
let showSwitchTimer = null;
let showStopTimer = null;

// ---------- one canvas over the map for the whole show ----------
const showCanvas = L.DomUtil.create("canvas", "show-canvas", map.getContainer());
const showCtx = showCanvas.getContext("2d");
const showLabel = L.DomUtil.create("div", "show-month", map.getContainer());

function sizeShowCanvas() {
    const size = map.getSize();
    const dpr = window.devicePixelRatio || 1;
    showCanvas.width = size.x * dpr;
    showCanvas.height = size.y * dpr;
    showCanvas.style.width = size.x + "px";
    showCanvas.style.height = size.y + "px";
    showCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
map.on("resize", sizeShowCanvas);
sizeShowCanvas();

// hide the dots during the zoom animation, redraw after
map.on("zoomstart", () => { showCanvas.style.visibility = "hidden"; });
map.on("zoomend", () => { showCanvas.style.visibility = ""; });

// a glowing dot, drawn once and then stamped for every worksite
const dotSprite = document.createElement("canvas");
dotSprite.width = dotSprite.height = 64;
(() => {
    const g = dotSprite.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255, 214, 150, 1)");
    grad.addColorStop(0.16, "rgba(255, 140, 0, 0.95)");
    grad.addColorStop(0.32, "rgba(255, 140, 0, 0.3)");
    grad.addColorStop(1, "rgba(255, 140, 0, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
})();

function showRadius(zoom) {
    return Math.max(1.6, 1.6 + (zoom - 11) * 1.1);
}

// ---------- every worksite's start and end, in date order ----------
let showItems = [];
let showEvents = [];

function toTime(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
}

function buildShowDots(data) {
    showItems = data.features
        .filter(f => f.geometry && f.geometry.type === "Point")
        .map(f => {
            const p = f.properties;
            // ended early? use the last day the City listed it
            let endIso = p.end_date;
            if (p.listed === false && p.last_seen && (!endIso || p.last_seen < endIso)) endIso = p.last_seen;
            const [lng, lat] = f.geometry.coordinates;
            const end = toTime(endIso);
            return {
                p,
                latlng: L.latLng(lat, lng),
                start: toTime(p.start_date),
                end: end === null ? Infinity : end,
                born: 0,
                dying: 0
            };
        })
        .filter(it => it.start !== null);

    showEvents = [];
    showItems.forEach(it => {
        showEvents.push({ t: it.start, type: 1, it });                       // appears
        if (isFinite(it.end)) showEvents.push({ t: it.end + DAY_MS, type: 0, it });   // fades after its last day
    });
    showEvents.sort((a, b) => a.t - b.t);
}

// ---------- the clock ----------
let clockTime = 0, clockEnd = 0, eventIndex = 0, lastFrame = 0, showRaf = null, shownMonth = null;
const activeItems = new Set();

function monthStart(month) {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).getTime();
}
function monthOf(t) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function startClock(fromMonth) {
    const now = performance.now();
    clockTime = monthStart(fromMonth);
    const [ly, lm] = LAST_MONTH.split("-").map(Number);
    clockEnd = new Date(ly, lm, 1).getTime();

    // worksites already active: sprinkle them in
    activeItems.clear();
    showItems.forEach(it => {
        it.dying = 0;
        if (it.start <= clockTime && it.end + DAY_MS > clockTime && passesFilters(it.p)) {
            it.born = now + Math.random() * FILL_IN_MS;
            activeItems.add(it);
        }
    });

    eventIndex = showEvents.findIndex(e => e.t > clockTime);
    if (eventIndex === -1) eventIndex = showEvents.length;
    shownMonth = fromMonth;
    lastFrame = now;
    cancelAnimationFrame(showRaf);
    showRaf = requestAnimationFrame(tick);
}

function tick(now) {
    const dt = Math.min(now - lastFrame, 100);
    lastFrame = now;
    if (playing) clockTime += dt / 1000 * SHOW_SPEED * DAY_MS;

    // every worksite whose date has come: pop in or start fading
    while (eventIndex < showEvents.length && showEvents[eventIndex].t <= clockTime) {
        const { type, it } = showEvents[eventIndex++];
        if (type === 1) {
            if (passesFilters(it.p)) { it.born = now; it.dying = 0; activeItems.add(it); }
        }
        else if (activeItems.has(it) && !it.dying) it.dying = now;
    }

    // new month: update the label, slider and count (light work only)
    const m = monthOf(clockTime);
    if (playing && m !== shownMonth && months.includes(m)) {
        shownMonth = m;
        onShowMonth(m);
    }
    if (playing && clockTime >= clockEnd) stopPlay();

    drawShow(now);
    showRaf = requestAnimationFrame(tick);
}

function easeOutBack(x) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function drawShow(now) {
    const size = map.getSize();
    showCtx.clearRect(0, 0, size.x, size.y);
    showCtx.globalCompositeOperation = "lighter";   // overlapping glows add up
    const base = showRadius(map.getZoom()) * 7;

    activeItems.forEach(it => {
        const age = now - it.born;
        if (age < 0) return;                          // still waiting to sprinkle in

        let alpha = 1;
        if (it.dying) {
            const f = (now - it.dying) / FADE_MS;
            if (f >= 1) { activeItems.delete(it); return; }
            alpha = 1 - f;
        }

        const pt = map.latLngToContainerPoint(it.latlng);
        if (pt.x < -20 || pt.y < -20 || pt.x > size.x + 20 || pt.y > size.y + 20) return;

        const s = base * easeOutBack(Math.min(age / POP_MS, 1));   // pop with a small bounce
        if (s <= 0) return;
        showCtx.globalAlpha = alpha;
        showCtx.drawImage(dotSprite, pt.x - s / 2, pt.y - s / 2, s, s);
    });
    showCtx.globalAlpha = 1;
}

function onShowMonth(m) {
    currentMonth = m;
    monthSlider.value = months.indexOf(m);
    updateShowLabel();
    updateMonthText();
}

// ---------- big month label ----------
function showNoteFor(month) {
    if (month < TRACKING_START) return "Tracking started in September 2026, so earlier months look emptier.";
    if (KNOWN_GAPS[month]) return KNOWN_GAPS[month];
    if (month > NOW_MONTH) return "Future: only permits issued so far.";
    return "";
}

function updateShowLabel() {
    showLabel.innerHTML = `
        <div class="show-month-name">${monthLabel(currentMonth)}</div>
        <div class="show-month-note">${showNoteFor(currentMonth)}</div>`;
}

// ---------- outlines draw themselves (like the cover page) ----------
function drawOutlines() {
    showOutlineLayer.eachLayer(l => {
        const el = l.getElement();
        if (!el) return;
        el.setAttribute("pathLength", "1");
        el.classList.remove("drawing");
        void el.getBoundingClientRect();
        el.classList.add("drawing");
    });
}

// ---------- entering and leaving ----------
function fadeLayersIn() {
    const el = map.getContainer();
    el.classList.add("fade-layers");
    clearTimeout(layerFadeTimer);
    layerFadeTimer = setTimeout(() => el.classList.remove("fade-layers"), 700);
}

function enterShowMode() {
    if (showMode || !showOutlineLayer || !showItems.length) return false;
    finishShowExit();
    showMode = true;

    const el = map.getContainer();
    el.classList.add("show-mode", "leaving-normal");   // dim the map, fade the colours out
    map.closePopup();
    updateShowLabel();

    clearTimeout(showSwitchTimer);
    showSwitchTimer = setTimeout(() => {               // then switch to the night view
        el.classList.remove("leaving-normal");
        if (!showMode) return;
        updateLayers();
        drawOutlines();
        startClock(currentMonth);
    }, 500);
    return true;
}

function exitShowMode() {
    if (!showMode) return;
    showMode = false;
    clearTimeout(showSwitchTimer);

    const el = map.getContainer();
    el.classList.remove("show-mode", "leaving-normal");
    el.classList.add("leaving-show");          // dots and outlines fade out…

    requestAnimationFrame(() => {              // …while the normal map is rebuilt once and fades in
        applyMonth();
        fadeLayersIn();
        updateLayers();
    });

    clearTimeout(showStopTimer);
    showStopTimer = setTimeout(finishShowExit, 550);
}

function finishShowExit() {
    clearTimeout(showStopTimer);
    cancelAnimationFrame(showRaf);
    showRaf = null;
    activeItems.clear();
    const size = map.getSize();
    showCtx.clearRect(0, 0, size.x, size.y);
    if (showOutlineLayer) map.removeLayer(showOutlineLayer);
    map.getContainer().classList.remove("leaving-show");
}

// ---------- play / pause ----------
function startPlay() {
    if (Number(monthSlider.value) >= months.length - 1) {   // at the end? start over
        monthSlider.value = 0;
        currentMonth = months[0];
    }
    if (!enterShowMode()) return;   // data not loaded yet
    playing = true;
    playButton.textContent = "❚❚";
    playButton.setAttribute("aria-label", "Pause");
}

function stopPlay() {
    if (!playing && !showMode) return;
    playing = false;
    playButton.textContent = "▶";
    playButton.setAttribute("aria-label", "Play through the months");
    exitShowMode();
}

playButton.addEventListener("click", () => (playing ? stopPlay() : startPlay()));
monthSlider.addEventListener("input", stopPlay);
document.getElementById("now-button").addEventListener("click", stopPlay);

// Clicking the map during the show: pause, then work as usual
map.on("click", e => {
    if (!showMode) return;
    stopPlay();
    const borough = boroughAt(e.latlng);
    if (borough) focusOn(borough);
});

// ==================================================
// "WATCH CONSTRUCTION OVER TIME" BUTTONS
// ==================================================
document.querySelectorAll("[data-start-show]").forEach(btn => {
    btn.addEventListener("click", () => {
        if (playing) return;
        if (btn.hasAttribute("data-open-map") && !isMapOpen()) {
            openMap();
            setTimeout(startPlay, 400);   // let the map finish opening first
        } else {
            startPlay();
        }
    });
});

// ==================================================
// EXPLORE TAB: SEARCH + "WHAT'S NEAR YOU"
// ==================================================
const searchGeocoder = L.Control.Geocoder.photon({
    geocodingQueryParams: { bbox: "-73.98,45.40,-73.47,45.70", lang: "fr" }
});
const searchForm    = document.getElementById("near-search");
const searchInput   = document.getElementById("near-input");
const searchResults = document.getElementById("near-results");
const nearBox       = document.getElementById("near-you");
const exploreTab    = document.getElementById("tab-explore");

map.createPane("nearPane");                        // the circle sits above the hexagons
map.getPane("nearPane").style.zIndex = 440;
map.getPane("nearPane").style.pointerEvents = "none";
const nearLayer = L.layerGroup().addTo(map);

let nearPlace = null;     // { latlng, name }
let nearRadius = 500;     // metres
let nearList = [];        // the closest worksites shown in the list
let searchTimer = null;
let searchToken = 0;

// Make text from the data safe to put in the page
function esc(s) {
    return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function fmtDist(d) {
    return d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
}

// ---------- searching ----------
function runSearch(q, pickIfOne) {
    const token = ++searchToken;
    searchResults.innerHTML = `<p class="near-msg">Searching…</p>`;
    searchGeocoder.geocode(q, results => {
        if (token !== searchToken) return;   // an older search finished late: ignore it
        searchResults.innerHTML = "";
        if (!results || !results.length) {
            searchResults.innerHTML = `<p class="near-msg">No address found. Try adding a street number or a borough.</p>`;
            return;
        }
        if (pickIfOne && results.length === 1) { pickResult(results[0]); return; }
        results.slice(0, 5).forEach(r => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "near-option";
            btn.textContent = r.name;
            btn.addEventListener("click", () => pickResult(r));
            searchResults.appendChild(btn);
        });
    });
}

function pickResult(r) {
    searchToken++;
    searchResults.innerHTML = "";
    searchInput.value = r.name;
    if (playing) stopPlay();
    jumpToNow();                     // a new search shows what's there right now
    showNearYou(r.center, r.name);
}

// Move the slider back to the current month (if it isn't there already)
function jumpToNow() {
    if (currentMonth === NOW_MONTH) return;
    monthSlider.value = nowIndex;
    currentMonth = NOW_MONTH;
    applyMonth();
}

// suggestions while typing
searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (q.length < 3) {
        searchResults.innerHTML = "";
        if (!q && nearPlace) clearNearYou();   // box emptied (or × clicked): close the results
        return;
    }
    searchTimer = setTimeout(() => runSearch(q, false), 350);
});

// Enter / the → button
searchForm.addEventListener("submit", e => {
    e.preventDefault();
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (q.length < 3) {
        searchResults.innerHTML = `<p class="near-msg">Type at least 3 characters.</p>`;
        return;
    }
    runSearch(q, true);
});

// ---------- the circle on the map ----------
function showNearYou(latlng, name, fit = true) {
    if (playing) stopPlay();
    if (focusedBorough) exitFocus();

    nearPlace = { latlng: L.latLng(latlng), name };
    nearLayer.clearLayers();

    const circle = L.circle(nearPlace.latlng, {
        pane: "nearPane",
        radius: nearRadius,
        color: "#f5f3ec",
        weight: 1.5,
        dashArray: "4 6",
        fillColor: "#1636a8",
        fillOpacity: 0.12,
        interactive: false
    }).addTo(nearLayer);

    L.circleMarker(nearPlace.latlng, {
        pane: "nearPane",
        radius: 7,
        color: "#1636a8",
        weight: 3,
        fillColor: "#f5f3ec",
        fillOpacity: 1,
        interactive: false
    }).addTo(nearLayer);

    if (fit) map.fitBounds(circle.getBounds(), { padding: [30, 30] });
    renderNearYou();
    showTab("explore");
    if (appContainer.classList.contains("sidebar-closed")) toggleButton.click();   // make sure the facts are visible
    sidebar.scrollTop = 0;                                                          // start at the top of the results
}

function clearNearYou() {
    nearPlace = null;
    nearLayer.clearLayers();
    searchInput.value = "";
    searchResults.innerHTML = "";
    renderNearYou();
    if (islandBounds) map.fitBounds(islandBounds, { padding: [20, 20] });
}

// ---------- the facts ----------
function montrealDensity() {
    let count = 0, area = 0;
    boroughFillLayer.eachLayer(l => {
        if (isLinkedCity(l.feature)) return;
        count += l.feature.properties.count;
        area += l.feature.properties.areaKm2;
    });
    return area ? count / area : 0;
}

function renderNearYou() {
    if (!nearBox) return;
    const showing = !!(nearPlace && allWorksites);
    exploreTab.classList.toggle("has-results", showing);   // hide the rest of Explore while results show
    if (!showing) { nearBox.innerHTML = ""; return; }

    const here = nearPlace.latlng;
    const R = nearRadius;
    const radiusLabel = R >= 1000 ? `${R / 1000} km` : `${R} m`;

    // every worksite inside the circle (any month)
    const near = [];
    allWorksites.features.forEach(f => {
        if (!f.geometry || f.geometry.type !== "Point") return;
        const [lng, lat] = f.geometry.coordinates;
        const d = here.distanceTo(L.latLng(lat, lng));
        if (d <= R && passesFilters(f.properties)) near.push({ p: f.properties, d, lat, lng });
    });

    // active in the selected month, closest first (a renewed permit counts once)
    const active = near.filter(n => isActive(n.p, currentMonth)).sort((a, b) => a.d - b.d);
    const activeCount = new Set(active.map(n => n.p.chain_id || n.p.permit_id)).size;

    const radiusButtons = [250, 500, 1000].map(r =>
        `<button type="button" data-radius="${r}" class="${r === R ? "is-active" : ""}">${r >= 1000 ? r / 1000 + " km" : r + " m"}</button>`
    ).join("");

    let html = `
        <button type="button" class="near-back">← Back to explore <span class="key-hint">Esc</span></button>
        <p class="borough-eyebrow">Near you · ${monthLabel(currentMonth)}</p>
        <p class="near-place">${esc(nearPlace.name)}</p>
        <div class="near-radius">${radiusButtons}</div>
        <div class="near-big">
            <span class="borough-num">${activeCount}</span>
            <span class="borough-unit">active worksite${activeCount === 1 ? "" : "s"} within ${radiusLabel}</span>
        </div>
        ${filtersActive() ? `<p class="near-compare">Filters are on: only matching worksites are counted.</p>` : ""}`;

    nearList = [];

    if (activeCount === 0) {
        html += `<p class="near-compare">Nothing active around here in ${monthLabel(currentMonth)}. Try a bigger circle or another month.</p>`;
    } else {
        // compared with the rest of Montréal
        const local = activeCount / (Math.PI * (R / 1000) ** 2);
        const avg = montrealDensity();
        const ratio = avg ? local / avg : 0;
        let compare;
        if (ratio >= 1.5) compare = `That's about <strong>${Math.round(ratio)} times</strong> more than an average part of Montréal.`;
        else if (ratio <= 0.67) compare = `That's quieter than an average part of Montréal.`;
        else compare = `That's close to the Montréal average.`;
        html += `<p class="near-compare">${compare}</p>`;

        // what it blocks
        const roadClosed     = active.filter(n => n.p.impact_road === "closed");
        const laneBlocked    = active.filter(n => n.p.impact_road === "lane" || n.p.impact_road === "lane_and_parking").length;
        const sidewalkClosed = active.filter(n => n.p.impact_sidewalk === "closed").length;
        const sidewalkNarrow = active.filter(n => n.p.impact_sidewalk === "narrowed").length;
        const bike           = active.filter(n => n.p.impact_bike === "closed" || n.p.impact_bike === "narrowed").length;
        const bus            = active.filter(n => n.p.impact_bus).length;
        const closedStreets  = [...new Set(roadClosed.flatMap(n => n.p.impact_streets || []))].slice(0, 4);

        const blocks = [];
        if (roadClosed.length) blocks.push(`<li class="impact impact-high">${roadClosed.length} street${roadClosed.length === 1 ? "" : "s"} fully closed${closedStreets.length ? `<small>${closedStreets.map(esc).join(" · ")}</small>` : ""}</li>`);
        if (sidewalkClosed)    blocks.push(`<li class="impact impact-high">${sidewalkClosed} sidewalk${sidewalkClosed === 1 ? "" : "s"} closed</li>`);
        if (laneBlocked)       blocks.push(`<li class="impact impact-medium">${laneBlocked} traffic lane${laneBlocked === 1 ? "" : "s"} blocked</li>`);
        if (sidewalkNarrow)    blocks.push(`<li class="impact impact-medium">${sidewalkNarrow} sidewalk${sidewalkNarrow === 1 ? "" : "s"} partly blocked</li>`);
        if (bike)              blocks.push(`<li class="impact impact-medium">${bike} bike path${bike === 1 ? "" : "s"} affected</li>`);
        if (bus)               blocks.push(`<li class="impact impact-medium">${bus} bus stop${bus === 1 ? "" : "s"} moved</li>`);

        html += `<h2>What it blocks</h2>`;
        html += blocks.length
            ? `<ul class="near-impacts">${blocks.join("")}</ul>`
            : `<p class="near-compare">No closures reported nearby.</p>`;
        html += `<p class="near-privacy">Based on the details the City gives. Some permits have none.</p>`;

        // ---------- good to know: short sentences, only the ones that apply ----------
        const facts = [];
        const thisMonth = currentMonth === NOW_MONTH ? "this month" : `in ${monthLabel(currentMonth)}`;

        // a permit that replaces an earlier one (same worksite continuing)
        const isRenewal  = q => q.chain_size > 1 && q.chain_position > 1;
        // a permit that has already been followed by a renewal
        const wasRenewed = q => q.chain_size > 1 && q.chain_position < q.chain_size;

        // 1. Permits scheduled to end this month, not renewed so far
        const ending = active.filter(n =>
            (n.p.end_date || "").slice(0, 7) === currentMonth && !wasRenewed(n.p)).length;
        if (ending) {
            facts.push(`<strong>${ending}</strong> permit${ending === 1 ? " is" : "s are"} scheduled to end ${thisMonth}. ${ending === 1 ? "It hasn't" : "None has"} been renewed so far.`);
        }

        // 2 + 3. Next month: truly new worksites vs. worksites continuing under a renewed permit
        const next = months[months.indexOf(currentMonth) + 1];
        if (next) {
            const nextMonth = currentMonth === NOW_MONTH ? "next month" : `in ${monthLabel(next)}`;
            const startingNext = near.filter(n => (n.p.start_date || "").slice(0, 7) === next);
            const brandNew   = startingNext.filter(n => !isRenewal(n.p)).length;
            const continuing = new Set(startingNext.filter(n => isRenewal(n.p)).map(n => n.p.chain_id)).size;

            if (brandNew)   facts.push(`<strong>${brandNew}</strong> new worksite${brandNew === 1 ? " is" : "s are"} planned to start ${nextMonth}.`);
            if (continuing) facts.push(`<strong>${continuing}</strong> worksite${continuing === 1 ? " continues" : "s continue"} ${nextMonth} under a renewed permit.`);
        }

        // 4. Who does most of the work around here
        const org = topValue(active.map(n => n.p.organization));
        if (org) facts.push(`<strong>${esc(org.name)}</strong> does most of the work around here.`);

        if (facts.length) {
            html += `<h2>Good to know</h2><ul class="borough-facts">${facts.map(f => `<li>${f}</li>`).join("")}</ul>`;
        }
        // the 5 closest worksites
        nearList = active.slice(0, 5);
        html += `<h2>Closest worksites</h2><ol class="near-list">${nearList.map((n, i) => `
            <li><button type="button" class="near-item" data-i="${i}">
                <span class="near-dist">${fmtDist(n.d)}</span>
                <span class="near-what">${esc(n.p.reason || "Worksite")}</span>
                <span class="near-who">${esc(n.p.organization || "Organization not specified")}</span>
            </button></li>`).join("")}</ol>`;
    }

    nearBox.innerHTML = html;

    // back to the normal Explore tab
    nearBox.querySelector(".near-back").addEventListener("click", clearNearYou);

    // circle size
    nearBox.querySelectorAll("[data-radius]").forEach(btn => btn.addEventListener("click", () => {
        nearRadius = Number(btn.dataset.radius);
        showNearYou(nearPlace.latlng, nearPlace.name);
    }));

    // click a worksite in the list: zoom to it and open its popup
    nearBox.querySelectorAll(".near-item").forEach(btn => btn.addEventListener("click", () => {
        const n = nearList[Number(btn.dataset.i)];
        map.setView([n.lat, n.lng], 17);
        setTimeout(() => {
            const layer = allDots.find(l => l.feature.properties.permit_id === n.p.permit_id);
            if (layer && map.hasLayer(layer)) layer.openPopup();
        }, 700);
    }));
}

// ==================================================
// EXPLORE TAB: FILTERS, DOT TOGGLES, FULL RANKING
// ==================================================
const selectReason = document.getElementById("filter-reason");
const selectOrg    = document.getElementById("filter-org");
const clearButton  = document.getElementById("filter-clear");

let filterReason = "";
let filterOrg = "";
const dotToggles = { ended: true, planned: true, renewed: true };

// Does this worksite match the chosen reason and organization?
function passesFilters(p) {
    if (filterReason && p.reason !== filterReason) return false;
    if (filterOrg && p.organization !== filterOrg) return false;
    return true;
}

function filtersActive() {
    return !!(filterReason || filterOrg);
}

// Fill the dropdowns with the most common reasons and organizations
function buildFilterOptions() {
    const reasons = {}, orgs = {};
    allWorksites.features.forEach(f => {
        const p = f.properties;
        if (p.reason) reasons[p.reason] = (reasons[p.reason] || 0) + 1;
        if (p.organization) orgs[p.organization] = (orgs[p.organization] || 0) + 1;
    });
    fillSelect(selectReason, reasons, 15);
    fillSelect(selectOrg, orgs, 20);
}

function fillSelect(select, counts, limit) {
    select.querySelectorAll("option:not([value=''])").forEach(o => o.remove());
    Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .forEach(([name]) => {
            const option = document.createElement("option");
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
}

// Filters changed: forget the old counts and recount everything
function clearCountCache() {
    boroughFillLayer.eachLayer(l => { delete l.feature.properties.monthCounts; });
    hexGeoLayer.eachLayer(l => { delete l.feature.properties.monthCounts; });
    Object.keys(monthTotals).forEach(k => delete monthTotals[k]);
}

function onFiltersChanged() {
    if (playing) stopPlay();
    filterReason = selectReason.value;
    filterOrg = selectOrg.value;
    clearButton.hidden = !filtersActive();
    clearCountCache();
    applyMonth();
    warmMonthCache();
}

selectReason.addEventListener("change", onFiltersChanged);
selectOrg.addEventListener("change", onFiltersChanged);
clearButton.addEventListener("click", () => {
    selectReason.value = "";
    selectOrg.value = "";
    onFiltersChanged();
});

// Checkboxes: ended / planned dots, red ring on renewed permits
document.querySelectorAll("[data-dot-toggle]").forEach(box => {
    box.addEventListener("change", () => {
        dotToggles[box.dataset.dotToggle] = box.checked;
        if (box.dataset.dotToggle === "renewed") {
            allDots.forEach(l => l.setStyle(dotStyle(l.feature.properties)));
        }
        updateDots();
    });
});

// ==================================================
// ABOUT TAB: "Data last updated" date
// ==================================================
loadJSON("data/last_updated.json")
    .then(u => {
        const raw = u.last_updated || u.updated || u.updated_at || u.date || u.timestamp;
        const d = raw ? new Date(raw) : null;
        if (d && !isNaN(d)) {
            document.getElementById("about-updated").textContent =
                d.toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" });
        }
    })
    .catch(() => {});   // if it fails, the dash stays