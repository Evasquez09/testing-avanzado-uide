const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const quote = require('../legacy/cotizador.cjs');
const { factors, keys, expected, hits, faults, inject } = require('../shipping.cjs');
const { random, shuffle, mean } = require('./stats.cjs');

const logistic = x => 1 / (1 + Math.exp(-x));
const same = (a, b) => a.totalCentavos === b.totalCentavos && a.diasHabiles === b.diasHabiles;
const idFor = row => keys.map(key => row[key]).join('/');

function factorial(levels) {
  return Object.entries(levels).reduce((rows, [name, values]) =>
    rows.flatMap(row => values.map(value => ({ ...row, [name]: value }))), [{}]);
}

function interactions(row, strength) {
  const names = Object.keys(row);
  const result = [];
  function take(start, current) {
    if (current.length === strength) {
      result.push(JSON.stringify(current.map(name => [name, row[name]])));
      return;
    }
    for (let i = start; i <= names.length - (strength - current.length); i++) {
      take(i + 1, [...current, names[i]]);
    }
  }
  take(0, []);
  return result;
}

function coverage(rows, strength) {
  return new Set(rows.flatMap(row => interactions(row, strength))).size;
}

function features(row) {
  return [1, Number(hits.insular(row)), Number(hits.heavy(row)), Number(hits.express(row)),
    Number(hits.fragile(row)), Number(hits.insured(row)), Number(hits.insular(row) && hits.express(row)),
    Number(hits.heavy(row) && hits.fragile(row)), Number(hits.remoteSchedule(row)),
    Number(hits.insular(row) && hits.express(row) && hits.insured(row))];
}

function impact(row) {
  return Math.min(5, 1 + Number(hits.insular(row)) + Number(hits.heavy(row) && hits.fragile(row))
    + Number(hits.express(row)) + Number(hits.insured(row)));
}

function train(observations) {
  if (!observations.length) throw new RangeError('Se requiere historial etiquetado');
  const sample = observations.map(record => ({ x: features(record.input), y: Number(record.failed) }));
  const weights = Array(sample[0].x.length).fill(0);
  for (let epoch = 0; epoch < 650; epoch++) {
    const gradient = weights.map((w, i) => i === 0 ? 0 : -0.007 * w);
    for (const { x, y } of sample) {
      const error = (y - logistic(weights.reduce((sum, weight, i) => sum + weight * x[i], 0))) / sample.length;
      x.forEach((value, i) => { gradient[i] += error * value; });
    }
    gradient.forEach((value, i) => { weights[i] += 0.8 * value; });
  }
  return weights;
}

function predict(weights, row) {
  const x = features(row);
  return logistic(weights.reduce((sum, weight, i) => sum + weight * x[i], 0));
}

const mandatory = [
  { Zona: 'Insular', Peso: 'P5', Servicio: 'Expreso', Embalaje: 'Fragil', Seguro: 'Si' },
  { Zona: 'Costa', Peso: 'P4', Servicio: 'Prioritario', Embalaje: 'Fragil', Seguro: 'No' }
];

function select(all, probability) {
  const candidates = all.map(input => ({ input, pairs: interactions(input, 2) }));
  const uncovered = new Set(candidates.flatMap(candidate => candidate.pairs));
  const chosen = [];
  function take(candidate) {
    chosen.push(candidate.input);
    candidate.pairs.forEach(pair => uncovered.delete(pair));
    candidates.splice(candidates.indexOf(candidate), 1);
  }
  for (const row of mandatory) take(candidates.find(candidate => idFor(candidate.input) === idFor(row)));
  while (uncovered.size) {
    let best = null;
    let bestGain = 0;
    let tieRisk = -1;
    for (const candidate of candidates) {
      const gain = candidate.pairs.filter(pair => uncovered.has(pair)).length;
      if (gain < bestGain || gain === 0) continue;
      const risk = 0.6 * (impact(candidate.input) / 5) + 0.4 * probability(candidate.input);
      if (gain > bestGain || risk > tieRisk) {
        best = candidate;
        bestGain = gain;
        tieRisk = risk;
      }
    }
    if (!best) throw new Error('No se pudo cerrar la cobertura por pares');
    take(best);
  }
  return chosen;
}

function campaigns(all) {
  // Cada intervalo es una ejecución controlada con una variante de negocio identificada.
  const releases = [0, 2, 1, 3, 4, 1, 0, 5, 2, 0, 1, 3, 2, 0, 1, 4, 0, 1];
  return releases.flatMap((faultIndex, i) => {
    const variant = faults[faultIndex];
    return shuffle(all, random(741122 + i * 71)).slice(0, 90).map(input => {
      const output = inject(quote(input), input, [variant]);
      return { window: i + 1, fault: variant.id, input, failed: !same(output, expected(input)) };
    });
  });
}

function audit(rows, all) {
  return { cases: rows.length, pairs: coverage(rows, 2), totalPairs: coverage(all, 2),
    triples: coverage(rows, 3), totalTriples: coverage(all, 3), exhaustive: all.length };
}

function orchestration(observations, actsRows) {
  const all = factorial(factors);
  const history = observations ?? campaigns(all);
  const training = history.filter(row => row.window <= 13);
  const holdout = history.filter(row => row.window > 13);
  const weights = train(training);
  const probability = row => predict(weights, row);
  const results = select(all, probability).map(input => ({
    input, id: idFor(input), impact: impact(input), probability: probability(input),
    risk: 0.6 * (impact(input) / 5) + 0.4 * probability(input),
    expected: expected(input), actual: quote(input)
  })).map(row => ({ ...row, passed: same(row.expected, row.actual) }))
    .sort((a, b) => b.risk - a.risk || a.id.localeCompare(b.id));

  const base = mean(training.map(row => Number(row.failed)));
  const brier = mean(holdout.map(row => (probability(row.input) - Number(row.failed)) ** 2));
  const brierBase = mean(holdout.map(row => (base - Number(row.failed)) ** 2));
  const budget = Math.ceil(holdout.length * 0.25);
  const found = test => [...holdout].sort((a, b) => test(b.input) - test(a.input))
    .slice(0, budget).filter(row => row.failed).length;
  const pict = readFileSync(join(__dirname, '../../data/aa2-pict.tsv'), 'utf8').trim().split(/\r?\n/).slice(1)
    .map(line => Object.fromEntries(line.split('\t').map((value, i) => [keys[i], value])));

  return {
    history, weights, training: training.length, holdout: holdout.length, brier, brierBase,
    budget, failedHoldout: holdout.filter(row => row.failed).length,
    learnedFound: found(row => 0.6 * (impact(row) / 5) + 0.4 * probability(row)),
    staticFound: found(impact), summary: audit(results.map(row => row.input), all),
    pict: audit(pict, all), acts: actsRows ? audit(actsRows, all) : null, results
  };
}

module.exports = { factorial, coverage, orchestration, campaigns, audit, mandatory, train, predict };
