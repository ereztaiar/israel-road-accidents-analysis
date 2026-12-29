# Road accidents in Israel

Analysis of road accidents with casualties in Israel, 2020-2024, and a site in Hebrew that shows the results:
charts, a map with filters by severity, people involved, time, road, city and police district, and a box that answers questions
written or spoken in Hebrew. The questions are read with fixed rules, not with an AI model.

**Site: https://ereztaiar.github.io/israel-road-accidents-analysis/**

Data: Central Bureau of Statistics public use files on [data.gov.il](https://data.gov.il/he/datasets/lamas/2023-puf).

## Run

Needs [Docker](https://docs.docker.com/get-started/get-docker/). The commands are for PowerShell; elsewhere use `cp` for the first one.

```powershell
Copy-Item .env.example .env    # then set TOKEN
docker compose up -d --build
docker compose exec -w /home/jovyan/work jupn python run_pipeline.py
docker compose restart site    # the site reads new data when it starts
```

- Jupyter: http://localhost:8082 (use `TOKEN`)
- Site: http://localhost:5174
- Jupyter MCP server: http://localhost:4042

Tests: `docker compose exec -w /home/jovyan/work jupn python -m pytest common/tests`, and for the question box: `docker compose exec site npm test`

The pictures in the map guide (`site/src/map/guide/`) are taken from the running site. After a change in the map or the data, take them again, on the computer itself: `node site/scripts/map-guide-images.mjs` (Node 22 or newer, and Chrome)

## Publishing

Commit the changes in `site/` and `chart_data/`, then run `python publish_site.py` on the computer itself (Python 3, no packages).
It builds the site in the container and pushes the built files to the branch `gh-pages`, which GitHub Pages serves.
The build also writes the page's text into `index.html` (`site/scripts/prerender.mjs`) and `sitemap.xml`, for search engines.

## New data

`python check_new_data.py` compares data.gov.il with `config/source_versions.json` and lists new, updated and removed files.
For a new year: add its data and dictionary links to `config/sources.json`, set `FORCE_DOWNLOAD=True` in `.env`, run
`docker compose up -d` and the pipeline, check the years written in the texts and in the picture `site/public/share.png`
(shown when the site is shared), run `python check_new_data.py --save`, then commit `chart_data/` and publish.

## Layout

| Path | What it is |
|---|---|
| `config/sources.json` | Links to download. Add a file here to include it |
| `config/source_versions.json` | Which version of each source file we have. Written by `check_new_data.py --save` |
| `config/city_locations.csv` | Center of each city, copied from the police_crimes project (חריש was added). The cities on the map are chosen in `common/map_layers.py` |
| `notebooks/01_download` | Links to `data/raw/*.csv` |
| `notebooks/02_download_map_layers` | Downloads the police boundaries, roads, junction names and city populations |
| `notebooks/03_clean` | Yearly files to one labelled `data/clean/accidents.parquet` |
| `notebooks/04_explore_columns` | For looking around and choosing columns. Saves nothing, not in the pipeline |
| `notebooks/05_analysis` | Tables for the site, in `chart_data/chart_data.json` |
| `notebooks/06_map` | Accidents, regions, roads and junctions for the map on the site |
| `notebooks/07_kaggle_export` | The table in English for Kaggle, in `data/export/kaggle/`. Labels: `config/english_labels.json`. [Published here](https://www.kaggle.com/datasets/ereztaiar/israel-road-accidents-2020-2024) |
| `notebooks/08_llms_txt` | `llms.txt` and two CSV files for AI tools, in `chart_data/`. The site serves them. Also `map_localities.json`, the locality of each accident, for the question box (rules in `site/src/map/ask.ts`) |
| `common/` | Python shared by the notebooks, with tests |
| `run_pipeline.py` | Runs the notebooks in order. Executed copies go to `runs/` |
| `check_new_data.py` | Checks data.gov.il for new files. See above |
| `publish_site.py` | Builds the site and publishes it on GitHub Pages. See above |
| `site/` | React + Vite site. It counts visits with Google Analytics only on the published address, and only after the visitor agrees. The events are listed in `site/src/analytics.ts`; the text of a question is never sent |

`data/` and `runs/` are gitignored and can be rebuilt. `chart_data/` is in git, because the published site is built from it.

## License

The code is under the [MIT license](LICENSE). It does not cover the data, which stays under the terms of its publishers (below),
or the fonts of the site, which are under the [SIL Open Font License](site/public/fonts-license.txt).

## Data source and license

The Central Bureau of Statistics (CBS), road accidents with casualties, public use files 2020-2024 (accessed 28.12.2026), available online:
https://data.gov.il/he/datasets/lamas/2023-puf, used according to the [CBS license](https://www.cbs.gov.il/en/Pages/Enduser-license.aspx).
The data was cleaned and joined here. The CBS does not endorse this project.

Also from data.gov.il: police boundaries (Israel Police), numbered roads and junction names (Ministry of Transport),
and city populations (Population and Immigration Authority).

## Good to know

- One row is one accident, not one casualty.
- The map, the question box and `roads.csv` count only accidents with a recorded location (49,827 of 49,941), so their numbers are slightly lower than in the charts.
- Codebook files are listed but disabled: the API returns them without labels. The dictionary files have the labels.
- Missing codes are -1 in the clean data. Leave them out of counts and averages.
- All accidents in the Judea and Samaria district carry the sub-district code for Hebron, so they are labelled with the district name.
