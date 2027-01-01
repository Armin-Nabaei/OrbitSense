# OrbitSense terrain comparison method

OrbitSense compares measured regional terrain around two planetary references with a small catalogue of Earth locations. The app exposes the measurements, their provenance, the comparison scale, and the contribution of each descriptor. It supports an initial search for experimental field settings. Each geological, environmental, or operational interpretation carries its own evidence.

## Reference areas and observations

The exact reference centres, body-specific coordinates, analysis footprints, elevation products, nominal posting sizes, and retrieval records are stored in `data/features.json` and `data/sources.json`. Downloaded crops preserve the actual observations used. Candidate windows follow the same declared physical size and analysis grid as their planetary reference.

The nominal analysis uses a 25.6 km square and 800 m cells, giving a 32 by 32 grid. Each square is centred at the coordinates below in a local azimuthal equidistant projection with metre units. This metric definition is the authoritative footprint, especially near the lunar pole where a geographic bounding box crosses the longitude seam.

| Reference | Centre | Footprint interpretation | Observation |
| --- | --- | --- | --- |
| Shackleton region | 89.67 degrees south, 129.78 degrees east | Mixed crater, rim, and exterior terrain | Adjusted LRO LOLA south-polar DEM with 80 m postings |
| Jezero western floor | 18.4447 degrees north, 77.4508 degrees east | Western floor and adjacent regional relief | MGS MOLA global DEM with nominal 463.09 m postings |

All thirteen Earth windows use NASADEM HGT v001. They lie within its 60 degrees north to 56 degrees south coverage. NASADEM is a reprocessing of the February 2000 SRTM observations. In particular, the Kilauea terrain snapshot predates later volcanic changes.

The adjusted polar LOLA product replaces the initially considered global 118 m grid. It supplies finer nominal sampling in the selected polar setting. The USGS public S3 copy of the MOLA product replaces an inaccessible planetarymaps download route. Both substitutions and exact asset URLs appear in the source records. The app uses no CTX, Landsat, Copernicus DEM, or WorldCover observations in this release.

Each location uses a local metric grid. Earth processing uses Earth coordinates. Lunar and Martian processing uses the corresponding body radius and coordinate convention. Relative elevations are measured within each window, so different absolute vertical datums do not enter the similarity calculation. Elevation is aggregated to the common analysis cell before terrain derivatives are calculated. Interpolation does not establish finer observational support.

The source metadata distinguishes nominal pixel spacing from effective support, missing cells, and filled or interpolated areas. Missing observations remain missing. A location with an incomplete core feature vector receives no score.

## Descriptors

| Descriptor | Units | Definition |
| --- | --- | --- |
| Slope | Degrees | Median slope derived from elevation gradients in metres on the common metric grid |
| Roughness | Metres | Root mean square elevation residual after subtracting a fitted planar surface |
| Relative relief | Metres | Difference between the 95th and 5th elevation percentiles |

These descriptors describe terrain at the declared grid and window scales. Roughness depends strongly on scale. Detrending reduces the effect of a uniform regional tilt on roughness, while slope retains that tilt as a separate measurement. Correlated descriptors can still influence a ranking together. The weight controls and relief-only baseline make that dependence visible.

## Similarity

For feature j, candidate observation x, reference observation t, and positive tolerance tau, descriptor agreement is `exp(-abs(x - t) / tau)`. The app normalizes the three positive feature weights to sum to one and reports `100 * sum(weight * agreement)`.

Every tolerance is recorded beside the reference measurements with its derivation. A tolerance states the scale of difference used by this demonstration. It requires scientific validation for a particular experimental purpose. The score is dimensionless agreement under this model. It is not a probability, an Earth-wide percentile, or a certification of suitability.

For each descriptor, the recorded tolerance is the maximum of a declared floor and twice the robust spread over the nominal reference and seven reference perturbations. Robust spread is 1.4826 times the median absolute deviation. The floors are 1 degree for slope, 100 m for roughness, and 250 m for relief. These are design scales rather than calibrated measurement errors.

| Reference | Slope tolerance in degrees | Roughness tolerance in m | Relief tolerance in m |
| --- | --- | --- | --- |
| Shackleton | 2.77153081 | 100 | 250 |
| Jezero | 1 | 100 | 250 |

All three core descriptors must be finite, and all tolerances must be positive. The all-zero weight setting cannot define a comparison and prompts the user to restore a positive weight. Changing weights changes the contribution of existing observations. It does not generate new measurements.

## Evaluation

`processing/evaluation.py` reproduces the browser score in Python. It records the nominal ranking, a relative-relief-only baseline, and sensitivity to feature weights, window sizes, and analysis resolutions represented in the saved observations.

The weight experiment uses 200 deterministic Dirichlet(1,1,1) draws. It reports top-three acceptance, rank quantiles, top-three overlap, and Spearman correlation. These shares describe chosen perturbations. They are not statistical confidence intervals. Resolution and window diagnostics retain the nominal reference tolerances to isolate changes in observed features.

The seven measured perturbations use 19.2 km and 32.0 km windows at 800 m, a 25.6 km window at 1600 m, and nominal-size windows shifted 3.2 km east, west, north, and south. Reference and candidate windows receive the same perturbation. Every recorded perturbation passed the usable-elevation threshold. There is no product-swap or finer-grid sensitivity experiment in this release.

Comparison sites are labelled explicitly. Their measured results are retained even when they score highly. The diagnostic fraction of candidate-comparison pairs ordered as expected describes this selected catalogue. The catalogue does not supply independently verified binary truth labels for these exact planetary references, so the diagnostic does not establish general classifier accuracy.

## Scientific interpretation

Published analog relationships are property-specific. NASA documents Death Valley terrain for Mars exploration activities, volcanic landscapes in Hawaiʻi for lunar field research, Atacama soils for biosignature investigations, and Lake Salda sediments in relation to Jezero. These documented relationships do not guarantee that an arbitrary local window reproduces the regional topography of the selected Shackleton or Jezero reference.

The source for these contextual examples is NASA's [Planetary Analog Explorer](https://science.nasa.gov/solar-system/analog-explorer/). NASA also describes the [Haughton crater setting](https://science.nasa.gov/solar-system/planetary-analogs/10-things-to-know-about-planetary-analogs/) and [lunar geology training in Iceland](https://science.nasa.gov/missions/artemis/nasas-artemis-ii-crew-uses-iceland-terrain-for-lunar-training/). Only sources corresponding to locations actually included should appear as candidate-specific evidence.

Terrain measurements cannot establish mineral composition, subsurface ice, habitat suitability, radiation shielding, geotechnical conditions, or operational safety. Gravity, atmosphere, illumination, weathering, and biological activity differ across bodies. Evidence cards identify the experimental activity that the measured geometry could help study and the observations still required for a stronger recommendation.

## Scope relative to the revised design

This working release implements the current request for a transparent, reproducible terrain comparison with measured sensitivity variants. The larger plan_2 design additionally proposes a systematic Earth catalogue, named-unit child-window retrieval, reference-derived background percentiles, cross-scale admission, and an independently labelled benchmark. Those research components require separate implementation and validation before their claims can enter the results.
