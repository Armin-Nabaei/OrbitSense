# OrbitSense

OrbitSense compares terrain at 13 Earth sites with reference areas on Mars and the Moon. The explorer lets users adjust feature weights and see how the ranking changes. It uses a fixed catalogue of measured terrain features. It does not search the entire Earth or process raw elevation rasters during a web request.

[Live demonstration](https://www.arminnabaei.com/orbitsense.html?target=jezero) · [Scoring method](static/orbitsense/docs/methodology.md) · [Evaluation](static/orbitsense/docs/evaluation.md) · [Data sources](static/orbitsense/data/sources.json)

## Run locally

Use Python 3.11 or 3.12. Run these commands from the project root on macOS or Linux.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest -v test_app
.venv/bin/python app.py
```

Open [the explorer](http://127.0.0.1:8057/orbitsense.html) and press Control+C in the terminal to stop the local server. The map needs internet access to load OpenStreetMap tiles.

## Project layout

- `app.py` serves the explorer locally without loading the portfolio application.
- `templates/orbitsense.html` defines the interface.
- `static/orbitsense/` contains the browser code, measured data, previews and supporting downloads.
- `test_app.py` checks the Flask routes, linked local assets and JSON data. These checks do not validate the scientific results.

For a manual check, switch between the two planetary targets, adjust the weights, select a site and verify the exported results against the displayed ranking.
