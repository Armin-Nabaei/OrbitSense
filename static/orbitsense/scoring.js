export const FEATURE_KEYS = Object.freeze(['slope_deg', 'roughness_m', 'relief_m']);

export function normalizeWeights(weights = {}) {
  const values = Object.fromEntries(FEATURE_KEYS.map(key => {
    const value = weights[key];
    return [key, Number.isFinite(value) && value > 0 ? value : 0];
  }));
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
  if (total === 0) return null;
  return Object.fromEntries(FEATURE_KEYS.map(key => [key, values[key] / total]));
}

export function compareFeatures(candidateFeatures = {}, targetFeatures = {}, weights = {}, tolerances = {}) {
  const normalized = normalizeWeights(weights);
  if (!normalized) return {score: null, contributions: {}, reason: 'Choose at least one feature weight.'};
  const contributions = {};
  for (const key of FEATURE_KEYS) {
    const candidate = candidateFeatures?.[key];
    const target = targetFeatures?.[key];
    const tolerance = tolerances?.[key];
    if (!Number.isFinite(candidate) || !Number.isFinite(target) || !Number.isFinite(tolerance) || tolerance <= 0) {
      return {score: null, contributions: {}, reason: 'Insufficient comparable terrain measurements.'};
    }
    const delta = Math.abs(candidate - target);
    const similarity = Math.exp(-delta / tolerance);
    contributions[key] = {similarity, weighted: normalized[key] * similarity, delta, weight: normalized[key]};
  }
  const score = 100 * Object.values(contributions).reduce((sum, item) => sum + item.weighted, 0);
  return {score, contributions, reason: null};
}

export function rankCandidates(candidates, target, weights, {includeComparisons = true} = {}) {
  const ranked = candidates
    .filter(candidate => includeComparisons || candidate.type !== 'comparison')
    .map(candidate => {
      const invalidCoverage = Number.isFinite(candidate.valid_fraction) && candidate.valid_fraction < 0.95;
      const invalidReference = Number.isFinite(target.valid_fraction) && target.valid_fraction < 0.95;
      const result = invalidCoverage || invalidReference
        ? {score: null, contributions: {}, reason: 'Insufficient valid elevation coverage. At least 95% is required.'}
        : compareFeatures(candidate.features, target.features, weights, target.tolerances);
      return {...candidate, ...result};
    })
    .sort((a, b) => {
      if (a.score === null && b.score !== null) return 1;
      if (b.score === null && a.score !== null) return -1;
      if (a.score !== b.score) return b.score - a.score;
      return String(a.name).localeCompare(String(b.name));
    });
  let rank = 0;
  return ranked.map(candidate => ({...candidate, rank: candidate.score === null ? null : ++rank}));
}
