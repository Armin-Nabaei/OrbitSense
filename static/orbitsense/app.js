import {FEATURE_KEYS, normalizeWeights, rankCandidates} from './scoring.js';

const featureInfo = {
  slope_deg: {name: 'Slope', unit: '°', digits: 2, input: 'weight-slope', output: 'value-slope'},
  roughness_m: {name: 'Roughness', unit: 'm', digits: 1, input: 'weight-roughness', output: 'value-roughness'},
  relief_m: {name: 'Elevation variation', unit: 'm', digits: 1, input: 'weight-relief', output: 'value-relief'},
};

const state = {data: null, evaluation: null, targetId: null, selectedId: null, weights: {slope_deg: 1, roughness_m: 1, relief_m: 1}, ranked: [], map: null, markerLayer: null, markers: new Map()};
const byId = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]));
const number = (value, digits = 1) => Number.isFinite(value) ? value.toLocaleString('en', {minimumFractionDigits: digits, maximumFractionDigits: digits}) : 'Unavailable';
const measurement = (value, key) => Number.isFinite(value) ? `${number(value, featureInfo[key].digits)} ${featureInfo[key].unit}` : 'Unavailable';
const target = () => state.data.targets.find(item => item.id === state.targetId);
const bodyName = value => value ? `${String(value).charAt(0).toUpperCase()}${String(value).slice(1)}` : 'Planetary';
const safeUrl = url => {
  try { const parsed = new URL(url, import.meta.url); return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : '#'; }
  catch { return '#'; }
};

function coordinates(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'Coordinates unavailable';
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}`;
}

function sourceRecords(ids) {
  return (ids || []).map(id => state.data.sources.find(source => source.id === id)).filter(Boolean);
}

function sourceLinks(records) {
  return records.map(source => `<a class="source-link" href="${escapeHtml(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.name)} <span aria-hidden="true">↗</span></a>`).join('');
}

function asText(value, targetId, fallback) {
  if (typeof value === 'string' && value) return value;
  if (Array.isArray(value)) return value.join(' ');
  if (value && typeof value === 'object') return value[targetId] || value.default || fallback;
  return fallback;
}

function initializeMap() {
  if (state.map) {
    state.map.remove();
    state.map = null;
    state.markerLayer = null;
    state.markers.clear();
  }
  if (!window.L) {
    byId('map-fallback').hidden = false;
    byId('map').hidden = true;
    return;
  }
  state.map = L.map('map', {worldCopyJump: true, minZoom: 1, maxZoom: 16, scrollWheelZoom: false}).setView([20, 0], 2);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'});
  let tileErrors = 0;
  tiles.on('tileerror', () => {
    tileErrors += 1;
    if (tileErrors >= 4) byId('map-note').textContent = 'Basemap tiles are unavailable. Site markers and coordinates remain interactive.';
  });
  tiles.addTo(state.map);
  L.control.scale({imperial: false}).addTo(state.map);
  state.markerLayer = L.layerGroup().addTo(state.map);
  state.map.on('focus', () => state.map.scrollWheelZoom.enable());
  state.map.on('blur', () => state.map.scrollWheelZoom.disable());
}

function candidateBounds(candidate) {
  const bounds = candidate.bounds;
  if (Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite)) return [[bounds[1], bounds[0]], [bounds[3], bounds[2]]];
  if (bounds && ['west', 'south', 'east', 'north'].every(key => Number.isFinite(bounds[key]))) return [[bounds.south, bounds.west], [bounds.north, bounds.east]];
  return null;
}

function updateMarkers() {
  if (!state.map) return;
  state.markerLayer.clearLayers();
  state.markers.clear();
  for (const site of state.ranked) {
    if (!Number.isFinite(site.lat) || !Number.isFinite(site.lon)) continue;
    const selected = site.id === state.selectedId;
    const marker = L.marker([site.lat, site.lon], {icon: L.divIcon({className: 'site-marker-container', html: `<span class="site-marker ${site.type === 'comparison' ? 'comparison-marker' : ''} ${selected ? 'is-selected' : ''}">${site.rank ?? '–'}</span>`, iconSize: [30, 30], iconAnchor: [15, 15]}), title: site.name, alt: `Select ${site.name}`});
    marker.bindTooltip(`${escapeHtml(site.name)}${site.score !== null ? ` · ${number(site.score)} / 100` : ' · Unranked'}`, {direction: 'top', offset: [0, -15]});
    marker.on('click', () => selectCandidate(site.id, false));
    marker.addTo(state.markerLayer);
    state.markers.set(site.id, marker);
    if (selected && site.footprint?.type === 'Polygon') {
      L.geoJSON(site.footprint, {style: {color: '#c67743', weight: 2, fillOpacity: 0.08}, interactive: false}).addTo(state.markerLayer);
    } else {
      const bounds = selected && candidateBounds(site);
      if (bounds) L.rectangle(bounds, {color: '#c67743', weight: 2, fillOpacity: 0.08, interactive: false}).addTo(state.markerLayer);
    }
  }
}

function fitMap() {
  if (!state.map) return;
  const points = state.ranked.filter(site => Number.isFinite(site.lat) && Number.isFinite(site.lon)).map(site => [site.lat, site.lon]);
  if (points.length) state.map.fitBounds(points, {padding: [45, 45], maxZoom: 9});
}

function renderTarget() {
  const selected = target();
  byId('target-tabs').innerHTML = state.data.targets.map(item => `<button class="target-tab ${item.id === selected.id ? 'active' : ''}" type="button" role="tab" aria-selected="${item.id === selected.id}" data-target="${escapeHtml(item.id)}"><span class="body-symbol" aria-hidden="true">${String(item.body).toLowerCase() === 'mars' ? '◉' : '◔'}</span><span>${escapeHtml(bodyName(item.body) || item.name)}<small>${escapeHtml(item.short_name || item.name)}</small></span><span class="target-check" aria-hidden="true">${item.id === selected.id ? '✓' : ''}</span></button>`).join('');
  byId('reference-body').textContent = `${bodyName(selected.body)} reference`;
  byId('reference-name').textContent = selected.name;
  byId('reference-description').textContent = selected.description || 'A fixed reference window measured from planetary elevation observations.';
  byId('reference-preview').hidden = !selected.preview;
  if (selected.preview) byId('reference-preview-image').src = safeUrl(selected.preview);
  byId('reference-coordinates').textContent = coordinates(selected.lat, selected.lon);
  const bounds = selected.bounds;
  let boundsText = 'The downloadable measurements contain the exact reference footprint.';
  if (Array.isArray(bounds) && bounds.length === 4) boundsText = `West ${number(bounds[0], 5)}°, south ${number(bounds[1], 5)}°, east ${number(bounds[2], 5)}°, north ${number(bounds[3], 5)}°.`;
  else if (bounds && typeof bounds === 'object') boundsText = `West ${number(bounds.west, 5)}°, south ${number(bounds.south, 5)}°, east ${number(bounds.east, 5)}°, north ${number(bounds.north, 5)}°.`;
  byId('reference-footprint').textContent = selected.footprint_description || boundsText;
  byId('reference-links').innerHTML = sourceLinks(sourceRecords(selected.source_ids));
  byId('tolerance-values').innerHTML = FEATURE_KEYS.map(key => `<div><span>${featureInfo[key].name}</span><strong>${measurement(selected.tolerances?.[key], key)}</strong></div>`).join('') + `<p>${escapeHtml(selected.tolerance_method || state.data.analysis?.tolerance_method || 'Tolerances are stored with the reference measurements. See the method report for their derivation.')}</p>`;
  renderEvaluation();
  const url = new URL(window.location.href);
  url.searchParams.set('target', selected.id);
  history.replaceState(null, '', url);
}

function updateWeights() {
  for (const key of FEATURE_KEYS) state.weights[key] = Number(byId(featureInfo[key].input).value);
  const normalized = normalizeWeights(state.weights);
  for (const key of FEATURE_KEYS) {
    byId(featureInfo[key].output).textContent = normalized ? `${Math.round(normalized[key] * 100)}%` : '0%';
    byId(featureInfo[key].input).setAttribute('aria-valuetext', normalized ? `${Math.round(normalized[key] * 100)} percent of total weight` : 'Zero weight');
  }
  byId('weight-error').hidden = normalized !== null;
  renderRankings();
}

function renderRankings() {
  const includeComparisons = byId('show-comparisons').checked;
  state.ranked = rankCandidates(state.data.candidates, target(), state.weights, {includeComparisons});
  if (!state.ranked.some(item => item.id === state.selectedId)) state.selectedId = state.ranked[0]?.id;
  byId('rank-count').textContent = state.ranked.length;
  byId('ranking-body').innerHTML = state.ranked.map(site => `<tr class="${site.id === state.selectedId ? 'selected-row' : ''}"><td class="rank-cell">${site.rank ?? '—'}</td><td><button type="button" class="site-select" data-site="${escapeHtml(site.id)}" aria-pressed="${site.id === state.selectedId}"><strong>${escapeHtml(site.name)}</strong><span>${escapeHtml(site.region || coordinates(site.lat, site.lon))}${site.type === 'comparison' ? '<em>COMPARISON CONTROL</em>' : site.type === 'known_analog' ? '<em class="analog-label">DOCUMENTED ANALOG</em>' : ''}</span></button></td><td class="score-cell">${site.score === null ? '<span title="Insufficient measurements or zero feature weights">—</span>' : `${number(site.score)}<div class="score-track"><i style="width:${site.score.toFixed(2)}%"></i></div>`}</td><td>${measurement(site.features?.slope_deg, 'slope_deg')}</td><td>${measurement(site.features?.roughness_m, 'roughness_m')}</td><td>${measurement(site.features?.relief_m, 'relief_m')}</td></tr>`).join('');
  const first = state.ranked.find(item => item.score !== null);
  const bestCandidate = state.ranked.find(item => item.type !== 'comparison' && item.score !== null);
  const controlFirst = first?.type === 'comparison';
  byId('fit-warning').hidden = !controlFirst;
  byId('fit-warning').textContent = controlFirst ? `A comparison control (${first.name}) ranks first. The best candidate scores ${number(bestCandidate?.score)} / 100. This catalogue provides limited support for a terrain match to the selected reference.` : '';
  byId('ranking-status').textContent = first ? `Rankings updated. ${first.name} ranks first with a terrain agreement score of ${number(first.score)}.` : 'All sites are unranked. Choose at least one feature weight and inspect data availability.';
  renderEvidence();
  updateMarkers();
}

function selectCandidate(id, zoom = true) {
  state.selectedId = id;
  for (const row of byId('ranking-body').rows) {
    const button = row.querySelector('[data-site]');
    row.classList.toggle('selected-row', button?.dataset.site === id);
    button?.setAttribute('aria-pressed', String(button.dataset.site === id));
  }
  renderEvidence();
  updateMarkers();
  const site = state.ranked.find(item => item.id === id);
  if (zoom && state.map && site) {
    const bounds = candidateBounds(site);
    if (bounds) state.map.fitBounds(bounds, {padding: [55, 55], maxZoom: 9});
    else state.map.setView([site.lat, site.lon], 7);
  }
}

function renderEvidence() {
  const site = state.ranked.find(item => item.id === state.selectedId);
  if (!site) return;
  const selected = target();
  byId('selected-name').textContent = site.name;
  byId('selected-coordinates').textContent = coordinates(site.lat, site.lon);
  byId('selected-kind').textContent = site.type === 'comparison' ? 'Comparison control' : site.type === 'known_analog' ? 'Documented analog' : 'Search candidate';
  byId('selected-kind').classList.toggle('control-kind', site.type === 'comparison');
  byId('selected-score').textContent = site.score === null ? '—' : number(site.score);
  byId('selected-target').textContent = `relative to ${selected.name}`;
  byId('selected-description').textContent = site.description || '';
  byId('candidate-preview').hidden = !site.preview;
  if (site.preview) byId('candidate-preview-image').src = safeUrl(site.preview);
  byId('feature-agreement').innerHTML = FEATURE_KEYS.map(key => `<div class="agreement-row"><span>${featureInfo[key].name}</span><div class="agreement-track"><i style="width:${((site.contributions[key]?.similarity || 0) * 100).toFixed(2)}%"></i></div><strong>${site.score === null ? '—' : `${Math.round(site.contributions[key].similarity * 100)}%`}</strong></div>`).join('');
  const ordered = FEATURE_KEYS.filter(key => site.contributions[key]).sort((a, b) => site.contributions[b].similarity - site.contributions[a].similarity);
  byId('selected-explanation').textContent = site.score === null ? site.reason : `${featureInfo[ordered[0]].name} has the closest agreement under the current tolerances. The absolute difference is ${measurement(site.contributions[ordered[0]].delta, ordered[0])}. ${featureInfo[ordered.at(-1)].name} has the largest normalized difference. Change the weights to inspect how these measurements influence the ranking.`;
  byId('selected-interpretation').textContent = asText(site.exploration_use, selected.id, asText(site.interpretation, selected.id, 'This location can support investigation of regional terrain geometry at the stated analysis scale. A specific field experiment needs independent evidence on materials, ground conditions, and access.'));
  byId('selected-limitations').textContent = asText(site.limitations, selected.id, 'Earth gravity, atmosphere, weathering, vegetation, and illumination differ from the planetary reference. Terrain measurements alone do not establish equivalent materials, habitability, or operational safety.');
  const validFraction = Number.isFinite(site.valid_fraction) ? `${number(site.valid_fraction * 100, 1)}% valid elevation cells` : 'Valid-data coverage is recorded in the source manifest';
  byId('selected-quality').textContent = `${validFraction}${site.quality ? ` · ${asText(site.quality, selected.id, '')}` : ''}`;
  byId('selected-measurements').innerHTML = `<table class="measurement-table"><thead><tr><th>Measurement</th><th>Earth</th><th>Reference</th></tr></thead><tbody>${FEATURE_KEYS.map(key => `<tr><th>${featureInfo[key].name}</th><td>${measurement(site.features?.[key], key)}</td><td>${measurement(selected.features?.[key], key)}</td></tr>`).join('')}</tbody></table>`;
  const evidenceUrl = site.evidence_url || site.evidence?.source_url;
  byId('selected-sources').innerHTML = sourceLinks(sourceRecords([...new Set([...(site.source_ids || []), ...(selected.source_ids || [])])])) + (evidenceUrl ? `<a class="source-link" href="${escapeHtml(safeUrl(evidenceUrl))}" target="_blank" rel="noopener noreferrer">Site interpretation source ↗</a>` : '');
  renderCandidateStability();
}

function renderEvaluation() {
  const evaluation = state.evaluation?.targets?.find(item => item.target_id === state.targetId);
  if (!evaluation) return;
  byId('evaluation-panel').hidden = false;
  byId('evaluation-reference').textContent = `Reference · ${target().name}`;
  const metrics = [
    {value: number(evaluation.weight_sensitivity?.median_spearman_rho, 2), label: 'Median rank correlation', detail: 'Across feature weight changes'},
    {value: Number.isFinite(evaluation.weight_sensitivity?.mean_top_k_overlap_fraction) ? `${number(100 * evaluation.weight_sensitivity.mean_top_k_overlap_fraction, 0)}%` : 'Unavailable', label: 'Mean shortlist overlap', detail: 'Across feature weight changes'},
    {value: number(evaluation.baseline?.comparison?.spearman_rho, 2), label: 'Relief baseline correlation', detail: 'Full method versus relief alone'},
  ];
  byId('evaluation-metrics').innerHTML = metrics.map(metric => `<div><strong>${escapeHtml(metric.value)}</strong><span>${escapeHtml(metric.label)}</span><small>${escapeHtml(metric.detail)}</small></div>`).join('');
  byId('evaluation-variants').innerHTML = `<div class="table-scroll"><table class="measurement-table"><thead><tr><th>Analysis setting</th><th>Window</th><th>Grid</th><th>Rank correlation</th><th>Shortlist overlap</th></tr></thead><tbody>${(evaluation.variant_sensitivity || []).map(variant => `<tr><th>${escapeHtml(variant.id)}</th><td>${number(variant.window_km, 1)} km</td><td>${number(variant.resolution_m, 0)} m</td><td>${number(variant.comparison?.spearman_rho, 2)}</td><td>${Number.isFinite(variant.comparison?.top_k_overlap_fraction) ? `${number(100 * variant.comparison.top_k_overlap_fraction, 0)}%` : 'Unavailable'}</td></tr>`).join('')}</tbody></table></div>`;
  renderCandidateStability();
}

function renderCandidateStability() {
  const evaluation = state.evaluation?.targets?.find(item => item.target_id === state.targetId);
  const candidate = evaluation?.weight_sensitivity?.candidate_rank_acceptability?.find(item => item.id === state.selectedId);
  byId('selected-stability').textContent = candidate ? `${candidate.name} appeared in the evaluation shortlist in ${number(100 * candidate.top_k_fraction, 0)}% of weight draws. Its 5th to 95th percentile ranks were ${number(candidate.rank_p05, 0)} to ${number(candidate.rank_p95, 0)}. These are sensitivity ranges.` : '';
}

function exportResults(format) {
  const selected = target();
  const result = {
    project: 'OrbitSense',
    exported_at: new Date().toISOString(),
    target: selected,
    analysis: state.data.analysis,
    weights: normalizeWeights(state.weights),
    include_comparison_controls: byId('show-comparisons').checked,
    score_definition: '100 × sum(normalized weight × exp(−absolute feature difference / target tolerance))',
    sources: state.data.sources,
    results: state.ranked.map(site => ({id: site.id, name: site.name, type: site.type, rank: site.rank, score: site.score, lat: site.lat, lon: site.lon, features: site.features, valid_fraction: site.valid_fraction, source_ids: site.source_ids, reason: site.reason})),
  };
  let content;
  if (format === 'json') content = JSON.stringify(result, null, 2);
  else {
    const csvCell = value => {
      let text = value === null || value === undefined ? '' : String(value);
      if (typeof value === 'string' && /^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const header = ['target_id', 'target_name', 'candidate_id', 'candidate_name', 'type', 'rank', 'score_0_100', 'latitude_deg', 'longitude_deg', 'slope_deg', 'roughness_m', 'relief_m', 'valid_fraction', 'weight_slope', 'weight_roughness', 'weight_relief', 'window_km', 'resolution_m', 'source_ids', 'reason'];
    const normalized = normalizeWeights(state.weights) || {};
    const rows = result.results.map(site => [selected.id, selected.name, site.id, site.name, site.type, site.rank, site.score, site.lat, site.lon, site.features?.slope_deg, site.features?.roughness_m, site.features?.relief_m, site.valid_fraction, ...FEATURE_KEYS.map(key => normalized[key]), state.data.analysis?.window_km, state.data.analysis?.resolution_m, (site.source_ids || []).join(';'), site.reason]);
    content = [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  }
  const blob = new Blob([content], {type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `orbitsense-${selected.id}-comparisons.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderProvenance() {
  byId('source-table').innerHTML = `<div class="table-scroll"><table class="provenance-table"><thead><tr><th>Observation or resource</th><th>Role / resolution</th><th>Public source</th></tr></thead><tbody>${state.data.sources.map(source => `<tr><th>${escapeHtml(source.name)}</th><td>${escapeHtml(source.role || '')}${source.resolution_m ? ` · ${escapeHtml(source.resolution_m)} m` : ''}</td><td><a href="${escapeHtml(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">Open source record ↗</a></td></tr>`).join('')}</tbody></table></div>`;
}

async function load() {
  byId('loading').hidden = false;
  byId('load-error').hidden = true;
  try {
    const response = await fetch(new URL('data/features.json', import.meta.url));
    if (!response.ok) throw new Error(`Feature file returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.targets) || data.targets.length < 1 || !Array.isArray(data.candidates) || !Array.isArray(data.sources)) throw new Error('Feature file schema is incomplete');
    state.data = data;
    const requested = new URL(window.location.href).searchParams.get('target');
    state.targetId = data.targets.some(item => item.id === requested) ? requested : data.targets.find(item => String(item.body).toLowerCase() === 'mars')?.id || data.targets[0].id;
    byId('site-count').textContent = data.candidates.length;
    byId('analysis-scale').textContent = `${number(data.analysis?.resolution_m, 0)} m cells`;
    byId('analysis-window').textContent = `${number(data.analysis?.window_km, 1)} × ${number(data.analysis?.window_km, 1)} km windows`;
    byId('application').hidden = false;
    initializeMap();
    renderTarget();
    updateWeights();
    renderProvenance();
    if (state.map) { state.map.invalidateSize(); fitMap(); }
    byId('loading').hidden = true;
    fetch(new URL('data/evaluation.json', import.meta.url)).then(response => response.ok ? response.json() : null).then(evaluation => {
      state.evaluation = evaluation;
      renderEvaluation();
    }).catch(() => { byId('evaluation-panel').hidden = true; });
  } catch (error) {
    byId('loading').hidden = true;
    byId('load-error').hidden = false;
    byId('application').hidden = true;
    console.error('OrbitSense feature loading failed', error.message);
  }
}

byId('target-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-target]');
  if (!button) return;
  state.targetId = button.dataset.target;
  renderTarget();
  renderRankings();
});
byId('target-tabs').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...byId('target-tabs').querySelectorAll('button')];
  const index = buttons.indexOf(event.target);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next].focus();
  buttons[next].click();
});
byId('ranking-body').addEventListener('click', event => {
  const button = event.target.closest('[data-site]');
  if (button) selectCandidate(button.dataset.site);
});
for (const key of FEATURE_KEYS) byId(featureInfo[key].input).addEventListener('input', updateWeights);
byId('reset-weights').addEventListener('click', () => {
  for (const key of FEATURE_KEYS) byId(featureInfo[key].input).value = 33;
  updateWeights();
});
byId('show-comparisons').addEventListener('change', renderRankings);
byId('fit-map').addEventListener('click', fitMap);
byId('download-csv').addEventListener('click', () => exportResults('csv'));
byId('download-json').addEventListener('click', () => exportResults('json'));
byId('show-tolerances').addEventListener('click', () => { byId('tolerance-values').hidden = !byId('tolerance-values').hidden; });
byId('retry-load').addEventListener('click', load);
byId('reference-preview-image').addEventListener('error', () => { byId('reference-preview').hidden = true; });
byId('candidate-preview-image').addEventListener('error', () => { byId('candidate-preview').hidden = true; });
load();
