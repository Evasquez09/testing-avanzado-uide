const jasmineCore = require('jasmine-core');
const { performance } = require('node:perf_hooks');
const quote = require('../legacy/cotizador.cjs');
const { faults, expected, inject } = require('../shipping.cjs');
const { browser, openLab, selectValues, submit } = require('../browser.cjs');
const { execute, flowFor } = require('../codeless.cjs');
const { listen } = require('../service.cjs');
const { site } = require('../site.cjs');
const { mean, variance, quantile, pearson, shuffle, random, pairedTest, adjustHolm } = require('./stats.cjs');
const assumptions = require('../../data/roi.json');

const tools = [
  { id: 'codeless', label: 'Codeless local', channel: 'Navegador' },
  { id: 'jasmine', label: 'Jasmine', channel: 'API HTTP' },
  { id: 'selenium', label: 'Selenium WebDriver', channel: 'Navegador' }
];

const blocks = [
  ['Insular','P5','Expreso','Fragil','Si'],
  ['Insular','P1','Economico','Propio','No'],
  ['Quito','P4','Estandar','Fragil','No'],
  ['Amazonia','P3','Programado','Caja','Si'],
  ['Sierra','P5','Programado','Fragil','Si'],
  ['Costa','P2','Expreso','Caja','No'],
  ['Insular','P4','Expreso','Propio','No'],
  ['Amazonia','P2','Programado','Fragil','No'],
  ['Quito','P1','Prioritario','Caja','Si'],
  ['Costa','P5','Expreso','Fragil','Si'],
  ['Sierra','P3','Economico','Propio','No'],
  ['Insular','P2','Programado','Caja','Si']
].map(([Zona, Peso, Servicio, Embalaje, Seguro], i) => ({
  id: 'E' + String(i + 1).padStart(2, '0'), input: { Zona, Peso, Servicio, Embalaje, Seguro }
}));

async function viaJasmine(url, scenario) {
  const core = jasmineCore.core(jasmineCore);
  const env = core.getEnv({ suppressLoadErrors: true });
  env.configure({ random: false });
  const { it, expect } = jasmineCore.interface(core, env);
  let infrastructure;
  env.addReporter({
    specDone(result) {
      infrastructure = result.failedExpectations.find(failure => !failure.matcherName);
    }
  });
  it(scenario.id, async () => {
    const response = await fetch(url + '/api/cotizar', { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(scenario.input) });
    if (!response.ok) throw new Error('Respuesta HTTP no comparable: ' + response.status);
    const result = await response.json();
    expect(result.totalCentavos).withContext('centavos').toBe(scenario.expected.totalCentavos);
    expect(result.diasHabiles).withContext('días').toBe(scenario.expected.diasHabiles);
  });
  const result = await env.execute();
  if (infrastructure) throw new Error(infrastructure.message);
  if (result.failedExpectations?.length) throw new Error(result.failedExpectations[0].message);
  return result.overallStatus === 'passed';
}

async function viaSelenium(driver, url, scenario) {
  await openLab(driver, url);
  await selectValues(driver, scenario.input);
  const result = await submit(driver);
  return result.totalCentavos === scenario.expected.totalCentavos && result.diasHabiles === scenario.expected.diasHabiles;
}

function artifact(tool, block, input) {
  const reference = expected(input);
  return tool === 'codeless'
    ? flowFor(block, input, reference)
    : { id: block, input, expected: reference };
}

function serialized(tool, fixture) {
  if (tool === 'codeless') return JSON.stringify(fixture, null, 2).split('\n');
  if (tool === 'selenium') return [fixture.id + ',' + Object.values(fixture.input).join(',') + ','
    + fixture.expected.totalCentavos + ',' + fixture.expected.diasHabiles];
  return ['it(' + JSON.stringify(fixture.id) + ', async () => {',
    ...Object.entries(fixture.input).map(([key, value]) => '  ' + key + ': ' + JSON.stringify(value) + ','),
    '  assertCentavos(' + fixture.expected.totalCentavos + ');',
    '  assertDias(' + fixture.expected.diasHabiles + ');', '});'];
}

function costs(id, runsPerWeek, costPerFailure) {
  const budget = assumptions.tools[id];
  const manual = (runsPerWeek * 26 * assumptions.manualMinutesPerRun / 60 * assumptions.hourlyRate);
  const cost = assumptions.hourlyRate * (budget.setupHours + 6 * budget.maintenanceHoursPerMonth
    + runsPerWeek * 26 * budget.reviewerMinutesPerRun / 60) + 6 * budget.monthlyToolBudget;
  const benefit = manual + costPerFailure;
  return { benefit, cost, net: benefit - cost, roi: 100 * (benefit - cost) / cost };
}

async function compare() {
  const local = await listen(site({ http: true }));
  const variants = [];
  let driver;
  try {
    for (const fault of faults) {
      const options = fault.ui ? { uiFault: fault.id } : { pricing: input => inject(quote(input), input, [fault]) };
      variants.push({ fault, local: await listen(site({ http: true, ...options })) });
    }

    driver = await browser();
    const browserVersion = (await driver.getCapabilities()).get('browserVersion');
    const runners = {
      codeless: (url, fixture) => execute(driver, url, fixture),
      jasmine: viaJasmine,
      selenium: (url, fixture) => viaSelenium(driver, url, fixture)
    };
    const { id: firstBlock, input: firstInput } = blocks[0];
    for (const tool of tools) {
      if (!await runners[tool.id](local.url, artifact(tool.id, firstBlock, firstInput))) {
        throw new Error(tool.label + ' falló en el calentamiento de la versión sana');
      }
    }

    const observations = [];
    const draw = random(202671);
    for (const { id, input } of blocks) {
      for (const { id: tool } of shuffle(tools, draw)) {
        const run = runners[tool];
        let start = performance.now();
        const old = artifact(tool, id, input);
        if (!await run(local.url, old)) throw new Error(tool + ' falló en el control ' + id);
        const developmentMs = performance.now() - start;

        start = performance.now();
        const newer = artifact(tool, id, { ...input, Seguro: input.Seguro === 'No' ? 'Si' : 'No' });
        if (!await run(local.url, newer)) throw new Error(tool + ' falló en el mantenimiento ' + id);
        const maintenanceMs = performance.now() - start;
        const before = serialized(tool, old);
        const after = serialized(tool, newer);
        const changedLines = before.filter((line, i) => line !== after[i]).length;

        const detected = [];
        for (const variant of variants) {
          if (!await run(variant.local.url, old)) detected.push(variant.fault.id);
        }
        observations.push({ block: id, input, tool, developmentMs, maintenanceMs, changedLines, detected });
      }
    }

    const summaries = tools.map(tool => {
      const rows = observations.filter(row => row.tool === tool.id);
      const time = field => {
        const values = rows.map(r => r[field]);
        return { mean: mean(values), variance: variance(values), median: quantile(values, 0.5), p95: quantile(values, 0.95) };
      };
      const detected = [...new Set(rows.flatMap(row => row.detected))].sort();
      const projectedDefects = assumptions.avoidableEscapes * assumptions.valuePerEscapedDefect
        * (detected.length / faults.length);
      return { ...tool, development: time('developmentMs'), maintenance: time('maintenanceMs'),
        editedLines: mean(rows.map(r => r.changedLines)), detected,
        timeCorrelation: pearson(rows.map(row => row.developmentMs), rows.map(row => row.maintenanceMs)),
        roi: costs(tool.id, assumptions.runsPerWeek, projectedDefects),
        sensitivity: assumptions.sensitivityRuns.map(runs => ({ runs, ...costs(tool.id, runs, projectedDefects) }))
      };
    });

    const tests = [];
    for (const field of ['developmentMs', 'maintenanceMs', 'detected']) {
      for (const [a, b] of [['codeless', 'jasmine'], ['codeless', 'selenium'], ['jasmine', 'selenium']]) {
        const values = tool => blocks.map(block => {
          const value = observations.find(row => row.block === block.id && row.tool === tool)[field];
          return field === 'detected' ? value.length : value;
        });
        tests.push({ field, a, b, ...pairedTest(values(a), values(b)) });
      }
    }
    return { browserVersion, observations, summaries, tests: adjustHolm(tests), assumptions,
      faults: faults.map(({ id, label, ui }) => ({ id, label, channel: ui ? 'interfaz' : 'negocio' })) };
  } finally {
    try {
      if (driver) await driver.quit();
    } finally {
      await Promise.all([local, ...variants.map(variant => variant.local)].map(server => server.close()));
    }
  }
}

module.exports = { compare };
