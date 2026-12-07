const search = require('../legacy/busquedaBinaria.js');
const quote = require('../legacy/cotizador.cjs');
const { api, listen } = require('../service.cjs');
const { createCatalog } = require('../catalog.cjs');
const { expected, factors, hits } = require('../shipping.cjs');
const { complexity } = require('../framework/complexity.cjs');
const { factorial } = require('./combinations.cjs');
const { mean, random } = require('./stats.cjs');

const names = ['búsqueda', 'cotizador', 'API'];
const horizons = [25, 50, 100, 250];

async function collect() {
  const rows = factorial(factors);
  const criticalRows = rows.filter(row => hits.fragile(row) && hits.heavy(row));
  const standardRows = rows.filter(row => !hits.fragile(row) || !hits.heavy(row));
  const draw = random(20261207);
  const keyList = [-12, 0, 7, 9, 18];
  const catalog = createCatalog(keyList.map(clave => ({ clave, etiqueta: 'Clave ' + clave })));
  const sizing = [complexity(search), complexity(quote), complexity(api())];
  let degraded = false;
  const service = await listen(api({
    catalog: { find: target => degraded ? null : catalog.find(target) }
  }));

  const history = [];
  try {
    for (let window = 1; window <= 20; window++) {
      for (const [moduleIndex, module] of names.entries()) {
        const exposure = 34 + Math.round(4 * window + 13 * draw());
        const profile = [0.23, 0.4, 0.59][moduleIndex] + 0.13 * Math.sin(window * 0.8 + moduleIndex);
        let critical = 0;
        const failureAt = [];
        for (let iteration = 0; iteration < exposure; iteration++) {
          const challenging = draw() < profile;
          const activeFault = challenging && draw() < [0.44, 0.54, 0.57][moduleIndex] / (1 + 0.24 * window);
          critical += Number(challenging);

          let failed;
          if (module === 'búsqueda') {
            const target = challenging ? (draw() < 0.5 ? -12 : 18) : (draw() < 0.5 ? 7 : 14);
            const result = search(keyList, target);
            const output = activeFault ? -1 : result;
            failed = output !== keyList.indexOf(target);
          } else if (module === 'cotizador') {
            const group = challenging ? criticalRows : standardRows;
            const input = group[Math.floor(draw() * group.length)];
            const output = quote(input);
            if (activeFault) output.totalCentavos -= 200;
            const reference = expected(input);
            failed = output.totalCentavos !== reference.totalCentavos || output.diasHabiles !== reference.diasHabiles;
          } else {
            degraded = activeFault;
            const target = challenging ? 18 : (draw() < 0.5 ? 7 : 12);
            const response = await fetch(service.url + '/api/busqueda?objetivo=' + target);
            const body = await response.json();
            const valid = keyList.includes(target)
              ? response.status === 200 && body.clave === target
              : response.status === 404 && body.codigo === 'NO_ENCONTRADO';
            failed = !valid;
          }
          if (failed) failureAt.push(iteration + 1);
        }
        history.push({ module, window, exposure, failures: failureAt.length, failureAt, criticalShare: critical / exposure,
          complexity: sizing[moduleIndex] });
      }
    }
    return history;
  } finally {
    await service.close();
  }
}

function mu(a, b, exposure) {
  return a * Math.log1p(b * exposure);
}

function fitLog(rows) {
  const end = rows.reduce((total, row) => total + row.exposure, 0);
  const count = rows.reduce((total, row) => total + row.failures, 0);
  if (!count) return { a: 0, b: 1 / end, end };
  let best = { score: -Infinity };
  // Máxima verosimilitud de los incrementos Poisson. Para cada b, a tiene solución cerrada.
  for (let i = 0; i <= 240; i++) {
    const b = Math.exp(-8 + (13 * i / 240)) / end;
    const a = count / Math.log1p(b * end);
    let elapsed = 0;
    let score = 0;
    for (const row of rows) {
      const rate = mu(a, b, elapsed + row.exposure) - mu(a, b, elapsed);
      elapsed += row.exposure;
      score += row.failures * Math.log(rate) - rate;
    }
    if (score > best.score) best = { a, b, end, score };
  }
  return best;
}

const features = row => [1, Math.log1p(row.complexity) - 2, row.criticalShare - 0.4, Math.log(row.window) - 2];
const dot = (weights, input) => weights.reduce((sum, weight, i) => sum + weight * input[i], 0);

function fitProfile(rows) {
  const data = rows.map(row => ({ ...row, vector: features(row) }));
  const baseline = (0.5 + data.reduce((sum, row) => sum + row.failures, 0)) /
    (1 + data.reduce((sum, row) => sum + row.exposure, 0));
  const coefficients = [Math.log(baseline), 0, 0, 0];

  // GLM Poisson con offset log(exposición) y penalización L2 fuera del intercepto.
  for (let step = 0; step < 2000; step++) {
    const gradient = coefficients.map((weight, i) => i === 0 ? 0 : -0.045 * weight);
    for (const row of data) {
      const residual = (row.failures - row.exposure * Math.exp(dot(coefficients, row.vector))) / data.length;
      row.vector.forEach((value, i) => { gradient[i] += residual * value; });
    }
    coefficients.forEach((value, i) => { coefficients[i] = value + 0.032 * gradient[i]; });
  }
  return coefficients;
}

function referenceRate(rows) {
  const recent = rows.slice(-4);
  return (recent.reduce((sum, row) => sum + row.failures, 0) + 0.5) /
    (recent.reduce((sum, row) => sum + row.exposure, 0) + 1);
}

function components(history, target, coeff = fitProfile(history)) {
  const prev = history.filter(row => row.module === target.module);
  const log = fitLog(prev);
  return {
    log: mu(log.a, log.b, log.end + target.exposure) - mu(log.a, log.b, log.end),
    profile: target.exposure * Math.exp(dot(coeff, features(target))),
    baseline: target.exposure * referenceRate(prev)
  };
}

function poissonQuantile(lambda, fraction) {
  let k = 0;
  let term = Math.exp(-lambda);
  let cumulative = term;
  while (cumulative < fraction) {
    k++;
    term *= lambda / k;
    cumulative += term;
  }
  return k;
}

function estimate(history) {
  const calibration = history.filter(row => row.window >= 13 && row.window <= 15)
    .map(row => ({ ...row, ...components(history.filter(previous => previous.window < row.window), row) }));
  const error = (row, weight) => Math.abs(row.failures - mix(row, weight));
  const weights = Array.from({ length: 21 }, (_, i) => i / 20);
  const weight = weights.reduce((best, next) => {
    const score = mean(calibration.map(row => error(row, next)));
    if (score < best.score) return { score, weight: next };
    return best;
  }, { score: Infinity }).weight;

  const backtest = history.filter(row => row.window >= 16).map(row => {
    const prev = history.filter(previous => previous.window < row.window);
    const fitted = components(prev, row);
    return { ...row, ...fitted, predicted: mix(fitted, weight) };
  });

  const coefficients = fitProfile(history);
  const modules = names.map(module => {
    const own = history.filter(row => row.module === module);
    const criticalShare = mean(own.slice(-4).map(row => row.criticalShare));
    const rows = backtest.filter(row => row.module === module);
    const predictions = horizons.map(exposure => {
      const target = { module, exposure, criticalShare, complexity: own.at(-1).complexity, window: 21 };
      const fitted = components(history, target, coefficients);
      const lambda = mix(fitted, weight);
      return { exposure, ...fitted, lambda, reliability: Math.exp(-lambda),
        lower: poissonQuantile(lambda, 0.05), upper: poissonQuantile(lambda, 0.95) };
    });
    return { module, complexity: own.at(-1).complexity, criticalShare, predictions,
      observedFailures: own.reduce((sum, row) => sum + row.failures, 0),
      mae: mean(rows.map(row => Math.abs(row.failures - row.predicted))),
      baselineMae: mean(rows.map(row => Math.abs(row.failures - row.baseline))) };
  });

  const mae = column => mean(backtest.map(row => Math.abs(row.failures - row[column])));
  return { horizons, coefficients, logWeight: 0.1 + 0.8 * weight, history, calibration, backtest, modules,
    mae: { combined: mae('predicted'), log: mae('log'), profile: mae('profile'), baseline: mae('baseline') } };
}

function mix(row, weight) {
  // Se conserva un aporte de cada modelo aunque la calibración favorezca a uno.
  const logWeight = 0.1 + 0.8 * weight;
  return logWeight * row.log + (1 - logWeight) * row.profile;
}

module.exports = { collect, estimate, fitLog, poissonQuantile };
