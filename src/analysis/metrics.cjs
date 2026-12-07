const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const { createInstrumenter } = require('istanbul-lib-instrument');
const { mean, quantile, pearson } = require('./stats.cjs');

function repeatability(reports, controlReports) {
  return [reports, controlReports].flatMap((runs, group) => {
    const titles = new Set(runs.flatMap(run => run.specs.map(spec => spec.title)));
    return [...titles].map(title => {
      const observations = runs.map(run => run.specs.find(spec => spec.title === title)).filter(Boolean);
      const { module, kind, complexity } = observations[0];
      const durations = observations.map(row => row.durationMs).filter(Number.isFinite);
      const statuses = observations.map(row => row.status);
      const passed = statuses.filter(status => status === 'passed').length;
      const failed = statuses.filter(status => status === 'failed').length;
      return { title, module, kind, complexity, control: group === 1, runs: observations.length, passed, failed,
        flaky: passed > 0 && failed > 0, statuses, medianMs: quantile(durations, 0.5),
        p95Ms: quantile(durations, 0.95), meanMs: durations.length ? mean(durations) : null };
    });
  });
}

function asFunction(source) {
  const env = { module: { exports: {} } };
  vm.runInNewContext(source, env, { filename: 'busqueda-controlada.js', timeout: 1000 });
  return { search: env.module.exports, coverage: env.__coverage__ };
}

function curve() {
  const source = readFileSync(join(__dirname, '../legacy/busquedaBinaria.js'), 'utf8');
  const alterations = [
    ['M01', 'numeros.length - 1', 'numeros.length - 2'],
    ['M02', 'return medio;', 'return medio + 1;'],
    ['M03', 'if (numeros[medio] === objetivo) return medio;', 'if (numeros[medio] === objetivo) return 2;'],
    ['M04', 'return -1;', 'return 0;'],
    ['M05', 'return -1;', 'return numeros.length ? -1 : 0;'],
    ['M06', 'numeros[medio] === objetivo', 'numeros[medio] === objetivo && numeros[medio] >= 0'],
    ['M07', 'numeros[medio] === objetivo', 'numeros[medio] === objetivo && numeros[medio] !== numeros[0]'],
    ['M08', 'numeros[medio] === objetivo', 'numeros[medio] === objetivo && numeros[medio] !== numeros.at(-1)'],
    ['M09', 'izquierda <= derecha', 'izquierda < derecha']
  ];
  const mutants = alterations.map(([id, previous, next]) => {
    if (!source.includes(previous)) throw new Error('Ancla de mutación experimental ausente: ' + id);
    return { id, search: asFunction(source.replace(previous, next)).search };
  });
  const cases = [
    [[2, 4, 6, 8, 10], 6, 2], [[2, 4, 6, 8, 10], 2, 0], [[2, 4, 6, 8, 10], 10, 4],
    [[2, 4, 6, 8], 7, -1], [[], 3, -1], [[-9], -9, 0]
  ];
  const stages = [
    ['Punto medio', 1], ['+ Extremo izquierdo', 2], ['+ Extremo derecho', 3],
    ['+ Ausencia interior', 4], ['+ Vacío y negativos', 6]
  ];
  const instrumented = createInstrumenter().instrumentSync(source, 'busqueda.js');
  const points = stages.map(([label, size]) => {
    const baseline = asFunction(instrumented);
    const checks = cases.slice(0, size);
    for (const [input, target, expected] of checks) {
      if (baseline.search(input, target) !== expected) throw new Error('Regresión en el control de cobertura');
    }
    const counts = Object.values(baseline.coverage['busqueda.js'].b).flat();
    const covered = counts.filter(Boolean).length;
    const detected = mutants.filter(mutant => checks.some(([input, target, expected]) =>
      mutant.search(input, target) !== expected)).map(mutant => mutant.id);
    return { label, size, covered, branches: counts.length, pct: 100 * covered / counts.length, detected };
  });
  return { points, totalDefects: mutants.length,
    pearson: pearson(points.map(point => point.pct), points.map(point => point.detected.length)) };
}

function mutationResult(raw) {
  const mutants = Object.values(raw.files).flatMap(file => file.mutants);
  const byStatus = Object.fromEntries([...new Set(mutants.map(row => row.status))].sort()
    .map(status => [status, mutants.filter(row => row.status === status).length]));
  const scoreBase = ['Killed', 'Timeout', 'Survived', 'NoCoverage']
    .reduce((total, status) => total + (byStatus[status] ?? 0), 0);
  return { total: mutants.length, byStatus,
    score: scoreBase ? 100 * ((byStatus.Killed ?? 0) + (byStatus.Timeout ?? 0)) / scoreBase : null,
    survivors: mutants.filter(mutant => mutant.status === 'Survived').map(mutant => ({
      line: mutant.location.start.line, mutator: mutant.mutatorName, replacement: mutant.replacement
    })) };
}

module.exports = { repeatability, curve, mutationResult };
