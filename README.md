https://shaynnonn.github.io/montrealconstructionobservation/
[README.md](https://github.com/user-attachments/files/33888508/README.md)
# Montréal Construction Observatory

GEOG 464, A2 MVP. Shannon Duong Ma.

## The project in five sentences

This is a current map of the island of Montreal showcasing the concentration of construction and it precise location. The goal is to make it friendly users so anyone can use it: resident, urban planners, commercial owners, anyone who is curious about the construction intensity. The current core action is to be able to visualise with color coding the distribution of borough caused by construction. It matters because it can help people understand where construction activity is concentrated and how it can affect them. All current data comes from the City of Montreal or the Federal Government database.

## How to run it

1. Open the project folder in VS Code.
2. Right-click `website/index.html` and choose **Open with Live Server**.
3. The map opens in your browser. It needs an internet connection for the basemap, the libraries and the address search.

To rebuild the data from scratch, open `notebooks/test.ipynb` and choose **Restart & Run All**. The last cell checks the output and prints "All checks passed".

## Term Project folder

| term_project | All the data, java script, html and style for this project |
|---|---|
| `raw_dataset/` | The original files, as downloaded from the portal |
| `notebooks/` | The pipeline notebook: cleans the data and writes the GeoJSON |
| `cleaned_dataset/` | The cleaned worksites as a CSV, for checking in Excel |
| `website/` | `index.html`, `app.js`, the stylesheet, and `data/` with the GeoJSON files the map loads |

## The pipeline

The notebook reads `entraves-travaux-en-cours.csv` ([2050] rows), keeps the useful columns and renames them to plain words, then removes:

- [0] exact duplicates
- [0] rows with no permit ID (the worksite can't be identified)
- [0] rows with no coordinates (the worksite can't be mapped)
- [0] rows outside the island of Montréal (bad coordinates)

It writes [2050] worksites to `website/data/worksites.geojson`. The check cell tests the count, that every point is inside Montréal, that every worksite has the properties the popup uses, and that the file is under 5 MB.

The borough densities (worksites per km²) and the hexagon counts are calculated in the browser with Turf.js, in `app.js`.

# Data sources

All data downloaded on [2026-09-25].

- [Entraves et travaux en cours](https://donnees.montreal.ca/dataset/info-travaux): construction worksites. Ville de Montréal, Creative Commons Attribution 4.0 International.
- [Administrative boundaries of the agglomeration of Montreal (boroughs and related cities)](https://open.canada.ca/data/en/dataset/9797a946-9da8-41ec-8815-f6b276dec7e9): borough and city boundaries[, and the island boundary]. Ville de Montréal, [CC BY 4.0 (Québec)](https://www.donneesquebec.ca/fr/licence/).
- Basemap: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Address search: Photon geocoder, using OpenStreetMap data.

Libraries: [Leaflet](https://leafletjs.com/), [Turf.js](https://turfjs.org/), [Leaflet Control Geocoder](https://github.com/perliedman/leaflet-control-geocoder).

Basemap: © OpenStreetMap contributors.

© 2026 Shannon Duong Ma. All rights reserved.

## Not in this iteration

- **Time slider by month**: Did not start the coding process for this feature yet
- **Budget and investment section**: Still trying to gather the dataset for the budget
- **Color Coding**: Debating to add a color coding per construction point
- **Label Named per Borough**: Debating between keeping the current label feature or having a permanent label feaeture of the borough visible


**Next thing I will build:** Time slider by month

## Testing

- The check cell passes: [2050] worksites, all inside Montréal, all with the popup fields.
- [What the check caught, e.g. the old column names didn't match the CSV, so the ID and dates were missing from the GeoJSON. Fixed in the rename step.]
- [Legend check: the borough legend ranges didn't match the colour cut-offs in `getBoroughColor`. Fixed.]

## AI disclosure

**Lane:** Blue 

The tool used was a mix of both Claude (Opus 5.5)and ChatGPT Plus: I broke the building in 4 sets, notbook, basemap + features, index, style

First set was to create the notebook where it can clean my data, and pass all check, converting my csv file to a geojson. Then the base script with minimal feaatures: What I ask was to create me a interactive map with js.code, then I slowly added features.

First feature added was to incorporate the cleaned data set and be able to see the construction point physically on the map, at first they were bunch of pins which made it very buggy since there are many worksite, I was then able to change to circles marker and then when u press a popup would pop

Second feature were to incorporate the hexagon features, I ask the AI tools to create me a code that will allow hexagon to be formatted on the island and color coded them by construction intensity, I decide to make the hexagon of the size of 500m in order to calculate how many construction was in one hexagon which then follow the color coding of it. It also then I added a zoom feature where at a certain level you get different kind of feature layer. The AI suggest that I used the script Turf in order to be able to handle the geographic calculation behind the scene such has creating the hexagon grid and counting which worsite point fall inside each exagon.

Third final feature was the borough level view, instead of having he hexagon as the first overview when you load the map. I decide to incorporate a easier on the eye approach having the borough seperate and the color coded per borough depending on the construction level. Smaller feature we added such as mouse overlay pop up, borough selected highlighted and greyed out zone when pressing a borough (hopefully going to add the budget window pannel here).

So far my testing phase consist of the check cell and live server, I would often need to press F12 in order to fix internal issues and modify my code accordingly.

## After Testing
What is the map about? The density of contstruction in montreal
What do the darkest color mean: The dark red means more construction in that area.

## A3 feature: Time Slider?

For A3 I will add a month slider, so that my reader can see which worksites are active in a given month and how many there are.
It has depth because it filters the worksites by their start and end dates and counts the ones active in the chosen month.
I will know it works when moving the slider changes the worksites on the map and the count updates to match.
My edge case is a month with no active worksites.

Test 1. I move the slider to June 2026, during the busy summer season.
 Expected: only worksites active in June 2026 are shown, and the text reads "X worksites active in June 2026."
 Result: passed

Test 2. I move the slider to a different month, January 2027.
 Expected: the June worksites disappear and are replaced by those active in January 2027, and the count updates.
 Result: passed

Test 3. I move the slider to a month with no active worksites.
 Expected: no worksites on the map, and the message "No active worksites in [month]. Try another month." No console error.
 Result: failed, there is always a worksite active.

 ## IMPORTANT NOTE
 This project is currently using data downloaded in September, so it is not currently live and updated data.

 New problem to solve with time slider option, construction seem alot less? not sure 

## Pre-flight report (Lab 7)
| Check | Result | What I did |
| --- | --- | --- |
| 1. Cold start | pass 
| 2. Read every label | pass
| 3. Ask twice | pass | press an hexagon (tell me how many worsite in that hexagon), change the slider, hexagon did not change with or removed itself - fixed 11/04 3:56pm
| 4. The edge | pass
| 5. The data does not come | pass | does not have a blank or silent page for readers - issue fixed 11/04 4:15pm |
| 6. On a phone (size view and my phone) | pass | button to close info tab fails, have to flip the phone on the other side to fully be able to use all feature of the map - issue is fixed 11/04 3:40pm
| 7. Mouse in my pocket | pass | button to close info, fail; rest is fine - issue is fixed 11/04 3:40pm
| 8. Accessibility audit | pass  | touch target do not have sufficient size or spacing | document does not have a main landmark accessibility is set at 95

## A3 After Testing Day - New Updates

Evidence: [Tester said the basemap could be change to focus more on the data given]
Severity: [1, Aesthetic Aspect]
My Change: [Change the basemap to a darker one]

Evidence: [Tester said back to montreal button and its info wasn't very visible]
Severity: [2, doesnt affect to much user usage but affect the quality]
My Change: [Change the whole feature, made it bigger and easier to use]

## Update 11/17/26 - Auutomatic Data Update

## Automatic data update

The map's data now updates itself. Twice a week (Monday and Thursday, 9:23 UTC), a GitHub Action downloads the latest
[Entraves et travaux en cours](https://donnees.montreal.ca/dataset/info-travaux) CSV from the City of Montréal,
cleans it, and commits the new data to this repo. The live site then shows the new data.

### How it works

| File | What it does |
|---|---|
| `.github/workflows/update-data.yml` | The schedule: tells GitHub when to run the update |
| `scripts/update_data.py` | The pipeline: downloads, cleans, merges and checks the data |

The script cleans the data with the same steps as `notebooks/test.ipynb` (same columns, same renaming, same removals),
then compares the new file with what it already knows, using `permit_id`:

- **New permit**: added, with `first_seen` set to today
- **Still in the City's file**: updated, with `last_seen` set to today
- **No longer in the City's file**: kept, with `listed: false` (the work is finished or the permit was removed)

The City's file only lists worksites that are active now, so without this step finished worksites would disappear.
The history started from the September 25, 2026 download, so worksites that ended before that date are not included.

### Data files it writes (`data/`)

- `worksites.geojson`: worksites active now (used by the map)
- `worksites_history.geojson`: every worksite seen since September 25, 2026, including finished ones
- `last_updated.json`: date of the last update and worksite counts

### Safety checks

The update stops without changing anything if:
- the download has fewer than half the worksites of the last run (probably a broken file)
- the City renamed or removed a column the map needs
- a worksite is outside Montréal or is missing a property the popup uses

If that happens, the run shows red in the Actions tab and GitHub sends me an email.

### Run it by hand

- On GitHub: **Actions → Update worksite data → Run workflow**
- On my computer: `python scripts/update_data.py` (needs `pandas`)

## Update 11/18/26

- What each worksite blocks (road, sidewalk, bike path, bus stop, streets) from the City's Impacts data

- Month slider uses the history: opens on the current month, Now button, notes for data gaps, status in popups (Active / Permit ended)

- Separate municipalities shown in dark grey with "No open construction data", at borough and hexagon level

- Hexagons clipped to the shoreline; hexagon grid extended to cover the whole island

- White outline around the borough in focus

- Renewed permit detection with contract-number check (18/18 confirmed), shown with a dark red ring and a popup describing the street occupation

- New tab icon

## Limitations

Coverage: the data covers City of Montréal streets in the 19 boroughs. Highways are managed by Québec (MTMD), and the separate municipalities don't publish open construction data.

Permits, not projects: dates are permit (occupation) dates, not project dates.

Ended does not mean finished: "Permit ended" means the City stopped listing it. Usually the work is done, but some permits are renewed under a new number.
History starts September 25, 2026, with a gap until November 18, 2026.

Impact details are missing for about 8% of worksites, and for worksites that ended before November 18, 2026
.
Hexagons are equal 500 m cells for comparing density; they don't follow borough limits. Hexagons along the shore are trimmed to the coastline.

## Rate the impact (resident ratings)

Visitors can rate how much a worksite affects them, directly in the worksite popup. The ratings are stored in Firebase Firestore and the averages are shown to everyone.

## What the visitor sees

When you zoom in and click a worksite dot, the popup shows the usual information (organization, dates, status, renewals, what it blocks) and, underneath, a "Impact ressenti / Perceived impact" panel:

the current averages for Noise, Sidewalk and Traffic (out of 5) and the number of ratings
three rows of buttons from 1 (barely affects me) to 5 (affects me a lot)
a Submit button (Update if you already rated this worksite)

Each browser gets one vote per worksite. Voting again updates the earlier vote instead of adding a new one. No account is needed: Firebase signs each visitor in anonymously in the background.