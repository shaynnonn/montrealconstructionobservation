# Development log: Montréal en chantier

GEOG 464 · Shannon Duong Ma

This file keeps the history of how the project was built: the A2 MVP, the A3 feature and its tests, the pre-flight report, testing day, and the updates after. The project description is in [README.md](README.md).

---

## A2: MVP (September–October 2026)

Working title at the time: **Montréal Construction Observatory**.

### The project in five sentences (A2 version)

This is a current map of the island of Montréal showing the concentration of construction and its precise location. The goal is to make it user-friendly so anyone can use it: residents, urban planners, commercial owners, anyone who is curious about construction intensity. The core action is to see, with colour coding, how construction is distributed across the boroughs. It matters because it can help people understand where construction activity is concentrated and how it can affect them. All data comes from the City of Montréal or the federal government database.

### The pipeline (A2 version)

The notebook (`notebooks/test.ipynb`) read `entraves-travaux-en-cours.csv` (2,050 rows), kept the useful columns and renamed them to plain words, then removed:

- 0 exact duplicates
- 0 rows with no permit ID (the worksite can't be identified)
- 0 rows with no coordinates (the worksite can't be mapped)
- 0 rows outside the island of Montréal (bad coordinates)

It wrote 2,050 worksites to `worksites.geojson`. The check cell tested the count, that every point is inside Montréal, that every worksite has the properties the popup uses, and that the file is under 5 MB. All data was downloaded on 2026-09-25.

### Not in that iteration

- **Time slider by month:** not started yet (done in A3)
- **Budget and investment section:** still trying to gather the budget data (later paused: budgets can't be matched to individual worksites)
- **Colour coding per construction point:** under consideration
- **Borough labels:** debating between hover labels and permanent labels

### Testing (A2)

- The check cell passes: 2,050 worksites, all inside Montréal, all with the popup fields.
- [What the check caught, e.g. the old column names didn't match the CSV, so the ID and dates were missing from the GeoJSON. Fixed in the rename step.]
- [Legend check: the borough legend ranges didn't match the colour cut-offs in `getBoroughColor`. Fixed.]

### After testing (A2)

- What is the map about? The density of construction in Montréal.
- What does the darkest colour mean? Dark red means more construction in that area.

---

## A3: Time slider (November 2026)

For A3 I added a month slider, so readers can see which worksites are active in a given month and how many there are. It has depth because it filters the worksites by their start and end dates and counts the ones active in the chosen month. I know it works when moving the slider changes the worksites on the map and the count updates to match. My edge case is a month with no active worksites.

| Test | Expected | Result |
|---|---|---|
| 1. Move the slider to June 2026 (busy summer season) | Only worksites active in June 2026 are shown, and the text reads "X worksites active in June 2026." | Passed |
| 2. Move the slider to January 2027 | The June worksites disappear and are replaced by those active in January 2027, and the count updates. | Passed |
| 3. Move the slider to a month with no active worksites | No worksites on the map, and the message "No active worksites in [month]. Try another month." No console error. | Failed: there is always a worksite active |

Note at the time: the project used data downloaded in September, so it was not live. With the time slider, construction seemed lower than expected in some months. (Explained later: the history only started on September 25, 2026, so earlier months only show worksites still active then.)

### Pre-flight report (Lab 7)

| Check | Result | What I did |
|---|---|---|
| 1. Cold start | Pass | |
| 2. Read every label | Pass | |
| 3. Ask twice | Pass | Clicked a hexagon (shows how many worksites are in it), then changed the slider: the hexagon didn't update. Fixed 11/04, 3:56 pm. |
| 4. The edge | Pass | |
| 5. The data does not come | Pass | No blank or silent page for readers. Fixed 11/04, 4:15 pm. |
| 6. On a phone (size view and my phone) | Pass | The button to close the info tab failed; I had to turn the phone sideways to use all features. Fixed 11/04, 3:40 pm. |
| 7. Mouse in my pocket | Pass | The button to close the info tab failed; the rest was fine. Fixed 11/04, 3:40 pm. |
| 8. Accessibility audit | Pass | Touch targets didn't have enough size or spacing; the document didn't have a main landmark. Accessibility score: 95. |

### Testing day: changes

| Evidence | Severity | My change |
|---|---|---|
| A tester said the basemap could be changed to focus more on the data. | 1, aesthetic | Changed to a darker basemap. |
| A tester said the "Back to Montréal" button and its info weren't very visible. | 2, doesn't affect use much but affects quality | Redesigned the whole feature, bigger and easier to use. |

---

## Update 11/17/26: Automatic data update

The map's data now updates itself. Twice a week (Monday and Thursday, 9:23 UTC), a GitHub Action downloads the latest *Entraves et travaux en cours* CSV, cleans it, and commits the new data to the repo.

- `.github/workflows/update-data.yml`: the schedule
- `scripts/update_data.py`: downloads, cleans, merges and checks the data (same cleaning steps as the notebook)

It compares the new file with the history using `permit_id`: new permits are added (`first_seen`), listed ones are updated (`last_seen`), and permits no longer listed are kept with `listed: false`, so finished worksites don't disappear. The history starts with the September 25, 2026 download.

Safety checks stop the update without changing anything if the download has fewer than half the worksites of the last run, if a needed column was renamed or removed, or if a worksite is outside Montréal or missing a popup property. A failed run shows red in the Actions tab and sends me an email.

## Update 11/18/26

- What each worksite blocks (road, sidewalk, bike path, bus stop, streets), from the City's Impacts data
- Month slider uses the history: opens on the current month, "Now" button, notes for data gaps, status in popups (Active / Permit ended)
- Separate municipalities shown in dark grey with "No open construction data," at borough and hexagon level
- Hexagons clipped to the shoreline; hexagon grid extended to cover the whole island
- White outline around the borough in focus
- Renewed permit detection with a contract-number check (18/18 confirmed), shown with a dark red ring and a popup describing the street occupation
- New tab icon

## Update (late November): Rate the impact

Visitors can rate how much a worksite affects them (noise, sidewalk, traffic, from 1 to 5) in the worksite popup. Ratings are stored in Firebase Firestore with anonymous sign-in, one vote per browser per worksite, and the averages are shown to everyone. Details on the stored data are in the README.

---

## Final redesign (December 2026)

New name: **Montréal en chantier**. Built on a separate `redesign` branch, then merged into `main`.

### What changed

- **Cover page:** cobalt "field notes" style, live count of active worksites, the island drawn as a sketch with every worksite.
- **Key facts page:** busiest borough per km², most active builder, longest current permit, all calculated live.
- **Map page:** a map preview that opens full screen (closes with Esc or ✕), next to the top 5 boroughs.
- **Full-screen explorer:** top bar with a live status, cobalt sidebar with Explore / Borough / About tabs, bottom timeline.
- **Show mode:** ▶ plays through time in a night view; each worksite pops in on its start date and fades on its end date.
- **Borough tab:** Montréal at a glance, all boroughs ranked, and facts for the borough you click (rank, density compared with the average, main organization, main reason, longest permit, renewals, busiest month).
- **"What's near you?":** address search with a 250 m / 500 m / 1 km circle, what it blocks, what's ending or starting, and the 5 closest worksites.
- **Filters** by reason and organization, options for the worksite dots, and the legend moved into the sidebar.
- **Smoother time changes:** counts calculated once per month and kept in memory; colours fade instead of snapping.
- **About tab** rewritten.

### Testing (final)

| Test | Expected | Result |
|---|---|---|
| Open the site from a cold start | Cover count and island sketch appear; no console errors | [result] |
| Open and close the full-screen map (click, ✕, Esc) | Map fills the screen, then returns to page 3 centred on the island | [result] |
| Click a borough, then press Esc twice | Borough facts appear; first Esc leaves the borough, second closes the map | [result] |
| Move the slider to a past and a future month | Map, counts, rankings and Borough tab update; data-gap notes appear | [result] |
| Press ▶, then click the map | Show mode starts; clicking pauses and returns to the normal map | [result] |
| Search an address, change the circle size, press Esc | Circle and results appear and update; Esc closes them | [result] |
| Pick a reason or organization filter | Everything recounts; "filtered" appears; Clear filters resets | [result] |
| Phone view | All pages readable; full-screen map usable | [result] |
| Data doesn't load (offline) | An error message instead of a blank page | [result] |