# OrbitSense

Which Earth sites have terrain that resembles the western floor of Jezero crater on Mars or the Shackleton region on the Moon? OrbitSense compares 13 Earth sites and shows how the ranking changes when you give more weight to slope, roughness or relief.

[Open the live explorer](https://www.arminnabaei.com/orbitsense.html?target=jezero) · [Read the method](static/orbitsense/docs/methodology.md) · [Inspect the results](static/orbitsense/docs/evaluation.md)

![OrbitSense terrain explorer with a planetary reference and the Earth comparison map](static/orbitsense/screenshots/explorer.jpg)

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Try a comparison

1. Select **Mars** and keep the three weights equal. Cima Volcanic Field ranks first among the 13 sites.
2. Set the slope and roughness weights to zero and keep relief positive. Compare the top three sites with the equal weight result.
3. Switch to **Moon** and include the comparison sites. The highest score is only 15.87 out of 100. Even the closest site in a small catalogue can be a poor match.

## From elevation to a ranking

I used a 25.6 km square at each site and resampled elevation onto a common 32 × 32 grid with 800 m cells. Each square has three measurements.

| Measurement | Definition |
| --- | --- |
| Slope | Median slope in degrees |
| Roughness | Root mean square deviation in metres from a fitted plane |
| Relative relief | Difference in metres between the 95th and 5th elevation percentiles |

For each measurement, the [scoring code](static/orbitsense/scoring.js) converts the absolute difference from the reference into an agreement score using `exp(−difference / tolerance)`. The browser normalizes the weights, takes a weighted average and multiplies by 100. The [method](static/orbitsense/docs/methodology.md) explains how the tolerances were set.

Python and Flask serve the interface and saved observations. JavaScript recalculates the ranking in the browser, so moving a slider does not require processing the original elevation data again.

## How stable are the results?

I compared the equal weight ranking with a simpler ranking based on relief alone. Both methods selected the same three leading sites for each target. The full ordering differed, especially for Shackleton.

| Target | Highest ranked site, including controls | Score out of 100 | Rank correlation with relief alone |
| --- | --- | ---: | ---: |
| Jezero western floor | Cima Volcanic Field | 63.78 | 0.929 |
| Shackleton region | Himalaya Relief Control | 15.87 | 0.819 |

Across 200 weight combinations, the mean overlap with the original top three was 90% for Jezero and 100% for Shackleton. Reducing the window from 25.6 km to 19.2 km changed one of the three leading sites for each target. The [evaluation report](static/orbitsense/docs/evaluation.md) covers seven variations in window size, grid resolution and position.

![Ranked Earth sites and terrain comparison results](static/orbitsense/screenshots/results.jpg)

The catalogue contains ten candidate sites and three controls. Scores describe terrain at the selected scale. They cannot establish geological equivalence, landing safety or the suitability of a field site for a mission.

## Run locally

Use Python 3.11 or 3.12. From the repository root on macOS or Linux, run the following commands.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest -v test_app
.venv/bin/python app.py
```

Open [OrbitSense locally](http://127.0.0.1:8057/orbitsense.html). Internet access is needed for the map tiles. Press Control+C in the terminal to stop the server.

The three [application tests](test_app.py) check routes, local assets and JSON data. The [scientific evaluation](static/orbitsense/data/evaluation.json) is separate. To inspect the preprocessing and evaluation scripts, see the `orbitsense/reproduce/` folder inside [source.zip](static/orbitsense/source.zip).

## Data and credits

- **Earth** · [NASADEM HGT v001](https://doi.org/10.5067/MEaSUREs/NASADEM/NASADEM_HGT.001)
- **Moon** · [LRO LOLA south polar elevation products](https://pgda.gsfc.nasa.gov/products/90), [Barker et al. (2023), The Planetary Science Journal, 4, 183](https://doi.org/10.3847/PSJ/acf3e1)
- **Mars** · [MGS MOLA digital elevation model, USGS](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_dem_463m)
- **Mapping** · [Leaflet license](static/orbitsense/vendor/leaflet-LICENSE.txt) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

The [source records](static/orbitsense/data/sources.json) document the observations. See the [credits](static/orbitsense/credits.txt) for software and data providers.

## Next research question

How often does a site stay in the top three when both the weights and the analysis window change together? A useful extension would report each site's rank range alongside its score.

Independent project by Armin Nabaei for NASA Space Apps 2026.
