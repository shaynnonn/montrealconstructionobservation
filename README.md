# Montréal en chantier

**Mapping active construction across the island of Montréal.**

GEOG 464 term project · Concordia University · Fall 2026 · Shannon Duong Ma

**Live site:** https://shaynnonn.github.io/montrealconstructionobservation/

---

## Introduction

Montréal en chantier is an interactive website that shows the density of active construction on the island of Montréal. It shows where construction is concentrated, who is doing the work, how long it lasts, and what it blocks for people living nearby.

## Purpose

Construction is part of daily life in Montréal, but it is hard to get the big picture. The City publishes a map of current worksites, but it only shows what is happening today and it is not built for comparing areas.

I made this site for anyone who is curious about construction in the city: residents, commercial owners, urban planners, or someone who just wants to know why their street is always blocked. It answers three questions:

- **Where** is construction concentrated, and which boroughs are the busiest for their size?
- **Who** is doing the work, and **why**?
- **How long** does it last, and how does it change over time?

It also lets visitors search their own address to see what is happening around them.

## How to use it

1. **Cover page:** a live count of active worksites, with the island drawn as a sketch.
2. **The numbers:** three key facts (busiest borough, most active builder, longest current permit).
3. **The map:** a preview of the map and the top 5 boroughs. Click the map to open the full-screen explorer.
4. **Full-screen explorer:**
   - **Map:** boroughs coloured by worksites per km² → 500 m hexagons when you zoom in → individual worksites with popups up close.
   - **Explore tab:** address search ("What's near you?"), filters by reason and organization, dot options, legend, and the show mode button.
   - **Borough tab:** Montréal at a glance and all boroughs ranked, or the facts of the borough you click.
   - **About tab:** what the site is, how it works and its limits.
   - **Timeline:** a month slider from January 2025 to December 2027, a "Now" button, and a ▶ button for show mode.
5. **Esc** steps back one level at a time: stop the show → leave the borough → close the search results → close the full-screen map.

## Data sources

| Data | Source | Licence |
|---|---|---|
| Construction worksites | Ville de Montréal: [Entraves et travaux en cours](https://donnees.montreal.ca/dataset/info-travaux) | CC BY 4.0 |
| Borough and linked city boundaries | Ville de Montréal: [Limites administratives de l'agglomération de Montréal (arrondissements et villes liées)](https://open.canada.ca/data/en/dataset/9797a946-9da8-41ec-8815-f6b276dec7e9) | CC BY 4.0 (Québec) |
| Island shoreline | Ville de Montréal: Limites terrestres | CC BY 4.0 |
| Basemap | © Stadia Maps, © OpenMapTiles, © OpenStreetMap contributors | ODbL / provider terms |
| Address search | Photon geocoder (komoot), using OpenStreetMap data | ODbL |

The worksite data is downloaded automatically twice a week (see Implementation). The history starts with the download of September 25, 2026.

## Implementation

### Built with

- **HTML, CSS and JavaScript** for the website, hosted on **GitHub Pages**
- **Leaflet** for the map, **Turf.js** for the geographic calculations (hexagon grid, point-in-polygon, areas), **Leaflet Control Geocoder** with **Photon** for the address search
- **Python (pandas)** and **GitHub Actions** for the automatic data update
- **Firebase** (Anonymous Authentication and Firestore) for the "Rate the impact" feature

### Project files

| File / folder | What it does |
|---|---|
| `index.html` | The page: cover, facts page, map page, full-screen explorer and its tabs |
| `script.js` | The map: layers, zoom levels, timeline, show mode, borough facts, address search, filters |
| `intro.js` | The cover count and island sketch, and the three key facts |
| `style.css`, `intro.css` | The styles |
| `impact-rating.js`, `impact-rating.css` | The "Rate the impact" panel in worksite popups |
| `firestore.rules` | The security rules for the stored ratings |
| `data/` | `worksites.geojson` (active now), `worksites_history.geojson` (every worksite seen), `last_updated.json`, borough and shoreline boundaries |
| `scripts/update_data.py` | The data pipeline: download, clean, merge, check |
| `.github/workflows/update-data.yml` | The schedule for the automatic update |

### The data pipeline

Twice a week (Monday and Thursday, 9:23 UTC), a GitHub Action runs `scripts/update_data.py`. It:

1. Downloads the City's latest *Entraves et travaux en cours* CSV.
2. Cleans it: keeps the useful columns, renames them to plain words, and removes duplicates, rows with no permit ID, rows with no coordinates, and rows outside the island.
3. Merges it with the history using `permit_id`:
   - **New permit:** added, with `first_seen` set to today.
   - **Still listed:** updated, with `last_seen` set to today.
   - **No longer listed:** kept, with `listed: false`, so finished worksites don't disappear.
4. Links renewed permits (a new permit replacing an earlier one at the same spot) into one chain, with a contract-number check.
5. Runs safety checks and stops without changing anything if the file looks broken (fewer than half the worksites of the last run, missing columns, worksites outside Montréal, or missing popup fields).

If a check fails, the run shows red in the Actions tab and GitHub emails me. The update can also be run by hand (**Actions → Update worksite data → Run workflow**, or `python scripts/update_data.py`).

### Calculations in the browser

- **Borough density:** active worksites in the borough ÷ borough area in km² (Turf.js).
- **Hexagons:** a 500 m grid over the island, clipped to the shoreline. Each hexagon counts the worksites inside it.
- **Active in a month:** a worksite counts if its permit started by that month and hadn't ended yet. For past months, if the City stopped listing it, it ends at the latest on the day it was last seen.
- **Renewals:** a permit and its renewal count as one worksite.
- **Speed:** counts are calculated once per month and kept in memory, so the slider and show mode stay smooth.

## Design decisions

- **One story, then free exploration.** The site opens like a short report (cover → three facts → map) before the full explorer. Visitors get the main message first, then can dig in.
- **A small map that opens full screen.** In the middle of a scrolling page, a full-size map traps the mouse wheel. The small preview avoids that, and **Esc** or **✕** closes the full-screen view.
- **Three zoom levels.** Boroughs from afar, hexagons in the middle, individual worksites up close. Each level answers a different question, and the map never shows thousands of dots at once.
- **Density per km², not raw counts.** Big boroughs would otherwise always look the busiest. Dividing by area makes boroughs comparable.
- **500 m hexagons.** Equal cells compare density fairly inside and across boroughs, and 500 m is about a few city blocks.
- **Keeping history.** The City only publishes what is active now. Keeping every worksite makes it possible to go back in time, which the City's map can't do.
- **Show mode.** Pressing ▶ switches to a night view where each worksite pops in on its start date and fades on its end date. It shows change over time better than borough colours changing slightly. It has its own layer, so it never changes the normal map, and clicking or pressing Esc returns to free exploration.
- **"What's near you?"** Residents care about their own street more than about borough averages, so the address search focuses on what affects them: closures, sidewalks, bus stops, and what is ending or starting soon.
- **Visual style.** A cobalt blue and white "field notes" style, inspired by a blue notebook with white pen. Numbers, data and controls use a clean font (Space Grotesk). Handwriting (Caveat) is only used for small human touches, never for data. Construction data stays in orange and red, because those colours read as construction.
- **Careful wording.** The data has limits (see below), so the site says "permit ends" instead of "work ends," "renewed" instead of "late," and "no renewal so far."
- **Accessibility.** Animations are turned off for visitors who ask their system for reduced motion, buttons have labels for screen readers, and the map can be closed with the keyboard.

## Limitations

- **Coverage:** the data covers City of Montréal streets in the 19 boroughs. Highways are managed by Québec (MTMD), and the separate municipalities (Westmount, Pointe-Claire and others) don't publish open construction data, so they appear in grey.
- **Permits, not projects:** dates are permit (street occupation) dates, not project dates.
- **Ended doesn't mean finished:** "Permit ended" means the City stopped listing it. Usually the work is done, but some permits are renewed under a new number.
- **A renewal doesn't mean a delay:** it can be a planned next phase. Renewal links are matched by my script, and some are marked "likely" when the match isn't certain.
- **History:** it starts on September 25, 2026, with a gap until November 18, 2026. Earlier months only show worksites still active then, so they look emptier than they really were.
- **Future months** only show permits already issued.
- **Impact details** (what each worksite blocks) are missing for about 8% of worksites, and for worksites that ended before November 18, 2026.
- **Hexagons** don't follow borough limits. Along the shore, they are trimmed to the coastline.
- **"Near you" density** compares the circle with the Montréal average. Circles near the river include water, so they can look quieter than they are.
- **Budgets** can't be matched to individual worksites, so spending isn't shown.
- **Ratings** are opinions from visitors. They aren't verified and may not represent the people who live near a worksite.
- **Impact on daily life:** the map shows where construction is and what the City reports it blocks, not how much it actually affects people.

## Stored user data and its handling

The site does not ask for or store names, emails, or accounts. Two features involve visitor data.

### 1. "Rate the impact" (stored in Firebase Firestore)

Visitors can rate how much a worksite affects them (noise, sidewalk and traffic, from 1 to 5) in the worksite popup.

- **Anonymous sign-in:** when the page loads, Firebase signs the visitor in anonymously in the background. This creates a random ID for that browser. No name, email, password or location is collected.
- **What is stored**, in one document per vote in the `ratings` collection:

  | Field | What it is |
  |---|---|
  | `permitId` | The worksite's permit number (public City data) |
  | `uid` | The random anonymous Firebase ID of the browser |
  | `noise`, `sidewalk`, `traffic` | The three ratings, whole numbers from 1 to 5 |
  | `updatedAt` | The time of the vote, set by Firebase's server |

- **One vote per browser per worksite:** the document is named `permitId_uid`, so voting again updates the earlier vote instead of adding a new one.
- **Who can see it:** anyone can read the ratings, because the popup shows the averages and the number of ratings. Individual votes are only linked to the random ID, not to a person.
- **Security rules** (`firestore.rules`): only a signed-in anonymous visitor can write, only their own vote, only with exactly these fields, only with scores from 1 to 5, and only with the server's time. **No one can delete votes from the site.**
- **Browser storage:** Firebase keeps the anonymous session in the browser's storage, so the same browser keeps the same ID. Clearing the browser data creates a new ID.
- **Retention:** votes are kept until I remove them from the Firebase console. Because votes aren't linked to an identity, I can't find "a person's" votes; I can only remove votes by permit or by anonymous ID.
- **The Firebase API key** in `impact-rating.js` is public by design. It only identifies the project; access is controlled by the security rules above.
- **Analytics:** the Firebase configuration includes a measurement ID, but Google Analytics is not started in the code, so no analytics are collected.

### 2. Address search ("What's near you?")

- The address a visitor types is sent to the **Photon** geocoding service (komoot) to find it on the map. The site itself doesn't store it, and nothing is saved when the search is cleared.
- The circle and results only exist in the visitor's browser while the page is open.

### Other third-party requests

Like most web maps, loading the page makes the visitor's browser request map tiles (Stadia Maps), fonts (Google Fonts), and libraries (unpkg). These services receive standard request information such as the IP address, under their own privacy policies. The site does not set its own cookies.

## AI disclosure

**Lane:** Blue

**Tools:** Claude (Opus 5.5) and ChatGPT Plus.

**A2 and A3:** I broke the build into four sets: the notebook, the basemap and features, the index, and the style. I used the AI tools to create the cleaning notebook, then a basic interactive map, and then I added features one at a time: worksite circles with popups, 500 m hexagons (the AI suggested Turf.js for the grid and point counts), zoom levels, the borough view with hover, highlight and focus, and the month slider. Details are in [DEVLOG.md](DEVLOG.md).

**Automatic update and history (November):** I used Claude to write the Python update script and the GitHub Action, the history and renewal linking, the "what it blocks" popups, and the "Rate the impact" feature with Firebase.

**Final redesign (December):** I used Claude to plan and write the redesign: the cover and facts pages, the map card that opens full screen, the sidebar tabs, the bottom timeline, show mode, the Borough tab facts, the "What's near you?" search, the filters, and the cobalt notebook style. I made the design decisions (layout, colours, what to show and how to word it), pasted the changes into my files myself, and tested everything in Live Server, using the browser console (F12) and VS Code's Problems panel to find and fix errors.

**What I checked myself:** that the numbers on the site match the map, that the wording doesn't claim more than the data shows (permit dates, renewals, "so far"), and that the site works when the data doesn't load.

## How to run it locally

1. Open the project folder in VS Code.
2. Right-click `index.html` and choose **Open with Live Server**.
3. The site opens in your browser. It needs an internet connection for the basemap, the libraries, the fonts and the address search.
4. To get the latest data first, run `git pull`.

## Development history

My lab work, tests and updates (A2 MVP, A3 time slider, pre-flight report, testing day, automatic update, final redesign) are in [DEVLOG.md](DEVLOG.md).

---

© 2026 Shannon Duong Ma. All rights reserved. Data © Ville de Montréal (CC BY 4.0).