const { spawnSync } = require('node:child_process');
const { mkdirSync, readFileSync, openSync, closeSync, unlinkSync, writeFileSync, renameSync } = require('node:fs');
const { join, relative, resolve, sep } = require('node:path');
const { performance } = require('node:perf_hooks');
const { build } = require('../src/site.cjs');
const { parseMatrix, runActs } = require('./acts.cjs');
const { batches } = require('./smerfs.cjs');
const smerfsReference = require('../data/smerfs-reference.json');
const { compare } = require('../src/analysis/study.cjs');
const { orchestration } = require('../src/analysis/combinations.cjs');
const { collect, estimate } = require('../src/analysis/reliability.cjs');
const { repeatability, curve, mutationResult } = require('../src/analysis/metrics.cjs');

const out = resolve('reports');
const dirs = ['logs', 'tests', 'history'];
const binaries = 'node_modules';
const jasmine = join(binaries, 'jasmine/bin/jasmine.js');
const coverage = join(binaries, 'nyc/bin/nyc.js');
const mutation = join(binaries, '@stryker-mutator/core/bin/stryker.js');
const lint = join(binaries, 'eslint/bin/eslint.js');
const stages = [];

function read(file) {
  return JSON.parse(readFileSync(join(out, file), 'utf8'));
}

function save(file, value) {
  const path = join(out, file);
  const tmp = path + '.' + process.pid + '.tmp';
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  renameSync(tmp, path);
}

function command(log, args, env = {}, allowed = [0]) {
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8', env: { ...process.env, ...env, FORCE_COLOR: '0' }, timeout: 150000,
    maxBuffer: 8 * 1024 * 1024
  });
  const output = (result.stdout ?? '') + (result.stderr ?? '');
  writeFileSync(join(out, 'logs', log + '.log'), output);
  if (!allowed.includes(result.status) || result.error) {
    throw new Error(log + ': ' + (result.error?.message ?? ('salida ' + result.status)) + '\n' + output.slice(-3500));
  }
  return result.status;
}

async function stage(id, name, work) {
  const begin = performance.now();
  process.stdout.write(name + '… ');
  try {
    const result = await work();
    stages.push({ id, name, state: 'passed', durationMs: performance.now() - begin });
    console.log('OK · ' + (stages.at(-1).durationMs / 1000).toFixed(2) + ' s');
    return result;
  } catch (error) {
    stages.push({ id, name, state: 'failed', durationMs: performance.now() - begin, message: error.message });
    save('pipeline.json', stages);
    console.log('FALLÓ');
    throw error;
  }
}

async function main() {
  mkdirSync(out, { recursive: true });
  const lock = join(out, '.verify-lock');
  let token;
  try {
    token = openSync(lock, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Ya existe una ejecución de verify en este directorio');
    throw error;
  }

  try {
    writeFileSync(token, String(process.pid));
    dirs.forEach(dir => mkdirSync(join(out, dir), { recursive: true }));
    await stage('static', 'Análisis estático · ESLint', () => command('eslint', [lint, '.', '--max-warnings', '0']));

    const tests = await stage('testing', 'Jasmine, contratos y cobertura Istanbul', () => {
      command('coverage', [coverage, '--check-coverage', '--branches', '90', '--lines', '95',
        process.execPath, jasmine, '--config=spec/support/jasmine.cjs'],
      { UIDE_SPEC_REPORT: join(out, 'tests/coverage.json') });
      return read('tests/coverage.json');
    });

    const mutants = await stage('mutation', 'Mutación · StrykerJS', () => {
      command('mutation', [mutation, 'run']);
      return mutationResult(read('mutation/mutation.json'));
    });

    const metrics = await stage('metrics', 'Estabilidad, duración y detección', () => {
      const suite = [];
      const control = [];
      for (let i = 0; i < 5; i++) {
        const file = 'tests/rerun-' + i + '.json';
        command('rerun-' + i, [jasmine, '--config=spec/support/jasmine.cjs'],
          { UIDE_SPEC_REPORT: join(out, file) }, [0, 3]);
        suite.push(read(file));
        const controlFile = 'tests/control-' + i + '.json';
        command('control-' + i, [jasmine, '--config=spec/support/flake.cjs'],
          { UIDE_FLAKE_TRIAL: String(i), UIDE_SPEC_REPORT: join(out, controlFile) }, [0, 3]);
        control.push(read(controlFile));
      }
      const repeated = repeatability(suite, control);
      if (!repeated.some(row => row.control && row.flaky)) throw new Error('El control de inestabilidad no se detectó');
      if (repeated.some(row => !row.control && row.failed)) throw new Error('Las repeticiones detectaron fallos en la suite');
      const coverageSummary = Object.fromEntries(Object.entries(read('coverage/coverage-summary.json'))
        .map(([file, counts]) => [file === 'total' ? file : relative(process.cwd(), file).split(sep).join('/'), counts]));
      return { specs: repeated, curve: curve(), coverage: coverageSummary, mutation: mutants };
    });

    const combinations = await stage('combinations', 'Combinatoria y priorización', async () => {
      const acts = process.env.UIDE_USE_ACTS === '1'
        ? await runActs() : parseMatrix(readFileSync('data/acts-reference.csv', 'utf8'));
      const result = orchestration(undefined, acts);
      const { summary, results, history } = result;
      if (summary.pairs !== summary.totalPairs || results.some(row => !row.passed)
          || result.acts.pairs !== summary.totalPairs) throw new Error('Auditoría combinatoria incompleta');
      save('history/combinations.json', history);
      return { ...result, history: undefined, actsFresh: process.env.UIDE_USE_ACTS === '1' };
    });

    const study = await stage('codeless', 'Codeless y estudio Jasmine/WebDriver', async () => {
      command('codeless', [join('scripts', 'codeless.cjs')]);
      const comparison = await compare();
      save('study.json', comparison);
      return comparison;
    });

    const reliability = await stage('reliability', 'Modelo predictivo de confiabilidad', async () => {
      const observations = await collect();
      save('history/reliability.json', observations);
      const inputs = batches(observations);
      const sameHistory = inputs.every(batch => smerfsReference.modules.some(row =>
        row.id === batch.id && row.inputSha256 === batch.inputSha256));
      return { ...estimate(observations), smerfs: sameHistory ? smerfsReference : null };
    });

    save('pipeline.json', stages);
    save('dashboard.json', { version: 1, generated: new Date().toISOString(), node: process.version,
      stages, suite: { passed: tests.specs.filter(row => row.status === 'passed').length, total: tests.specs.length },
      metrics, combinations, study, reliability });
    build();
    console.log('Dashboard generado en reports/site. Ábrelo con npm start.');
  } finally {
    closeSync(token);
    unlinkSync(lock);
  }
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; });
