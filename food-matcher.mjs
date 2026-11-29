export function foodKey(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

const stopWords = new Set(['a', 'an', 'and', 'as', 'for', 'from', 'in', 'of', 'or', 'the', 'to', 'with']);
const cookingTerms = new Map([
  ['baked', 'bake'], ['boiled', 'boil'], ['broiled', 'broil'], ['cooked', 'cook'],
  ['fried', 'fry'], ['grilled', 'grill'], ['roasted', 'roast'], ['steamed', 'steam']
]);

export function foodTerms(value) {
  return foodKey(value).split(' ').filter(term => term && !stopWords.has(term)).map(term => {
    if (cookingTerms.has(term)) return cookingTerms.get(term);
    if (term.length > 4 && term.endsWith('ies')) return term.slice(0, -3) + 'y';
    if (term.endsWith('oes')) return term.slice(0, -2);
    if (term.length > 3 && /[^su]s$/.test(term)) return term.slice(0, -1);
    return term;
  });
}

export function buildFoodIndex(foods) {
  const byTerm = new Map();
  const rows = foods.map(([id, description, values, aliases = [], metadata]) => {
    const terms = foodTerms(description);
    const uniqueTerms = new Set(terms);
    const row = { id, description, values, metadata, name: aliases[0] ?? description, terms, uniqueTerms,
      key: foodKey(description), phrase: ` ${terms.join(' ')} ` };
    for (const term of uniqueTerms) {
      if (!byTerm.has(term)) byTerm.set(term, new Set());
      byTerm.get(term).add(row);
    }
    return row;
  });
  return { rows, byTerm };
}

export function foodCandidates(buckets) {
  if (!buckets.length || buckets.some(bucket => !bucket?.size)) return [];
  const [smallest, ...others] = [...buckets].sort((a, b) => a.size - b.size);
  return [...smallest].filter(row => others.every(bucket => bucket.has(row)));
}

export function matchFeatures(query, row, idf) {
  const matched = new Set(query);
  const matchedWeight = [...matched].reduce((sum, term) => sum + idf[term], 0);
  const titleWeight = [...row.uniqueTerms].reduce((sum, term) => sum + idf[term], 0);
  return [
    matchedWeight / titleWeight,
    Number(row.terms[0] === query[0]),
    Number(row.phrase.includes(` ${query.join(' ')} `))
  ];
}

export function matchScore(features, weights) {
  return features.reduce((score, feature, index) => score + feature * weights[index], 0);
}

function oneEditAway(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let index = 0;
  while (index < a.length && a[index] === b[index]) index++;
  if (a.length !== b.length) {
    const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
    return longer.slice(index + 1) === shorter.slice(index);
  }
  return a.slice(index + 1) === b.slice(index + 1)
    || (a[index] === b[index + 1] && a[index + 1] === b[index]
      && a.slice(index + 2) === b.slice(index + 2));
}

function resolveTerm(term, byTerm, last, approximate) {
  if (byTerm.has(term)) return [term];
  if (!approximate) return [];
  const vocabulary = [...byTerm.keys()];
  if (last && term.length >= 2) {
    const prefixes = vocabulary.filter(word => word.startsWith(term));
    if (prefixes.length) return prefixes;
  }
  return term.length >= 4 ? vocabulary.filter(word => oneEditAway(term, word)) : [];
}

export function createFoodMatcher({ foods, idf, weights }) {
  const { rows, byTerm } = buildFoodIndex(foods);
  const aliases = foods.flatMap((food, index) =>
    (food[3] ?? []).map(name => [foodKey(name), rows[index]]));

  return function findFoods(value, limit = 4) {
    const key = foodKey(value);
    if (key.length < 2) return [];
    const found = new Map();
    for (const [alias, row] of aliases) {
      const exactRank = row.metadata && row.key === key ? 5 : row.metadata ? 4 : 3;
      const rank = alias === key ? exactRank : 1;
      if (alias.startsWith(key) && rank > (found.get(row)?.[0] ?? 0)) found.set(row, [rank, 0]);
    }
    const query = foodTerms(key);
    const approximate = !found.size && !/[^\x00-\x7F]/.test(value);
    const terms = query.map((term, index) => resolveTerm(term, byTerm, index === query.length - 1, approximate));
    const buckets = terms.map(choices => choices.length === 1 ? byTerm.get(choices[0])
      : new Set(choices.flatMap(choice => [...byTerm.get(choice)])));
    for (const row of foodCandidates(buckets)) {
      const resolved = terms.map(choices => choices.find(term => row.uniqueTerms.has(term)));
      const score = matchScore(matchFeatures(resolved, row, idf), weights);
      const rank = Math.max(row.key === key ? 2 : 0, found.get(row)?.[0] ?? 0);
      found.set(row, [rank, score]);
    }
    return [...found].sort(([, a], [, b]) => b[0] - a[0] || b[1] - a[1])
      .slice(0, limit).map(([row]) => row);
  };
}
