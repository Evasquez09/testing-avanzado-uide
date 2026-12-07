const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { collect } = require('../src/analysis/reliability.cjs');

const fileIds = { búsqueda: 'busqueda', cotizador: 'cotizador', API: 'api' };

function batches(history, directory = 'reports/smerfs') {
  mkdirSync(directory, { recursive: true });
  return Object.entries(fileIds).map(([module, id]) => {
    const intervals = history.filter(row => row.module === module);
    let total = 0;
    let prior = 0;
    let failures = 0;
    const menu = ['0', '0', '2', '0', '2', '1'];
    for (const row of intervals) {
      for (const at of row.failureAt) {
        const absolute = total + at;
        menu.push((absolute - prior) + ' 1');
        prior = absolute;
        failures++;
      }
      total += row.exposure;
    }
    if (total > prior) menu.push((total - prior) + ' 0');
    menu.push('-1 0', '4', '0', '8', '1', '5', '0', '4', '50', '0', '0', '0', '7', '9');
    const text = menu.join('\n') + '\n';
    writeFileSync(join(directory, id + '.in'), text, 'ascii');
    return { module, id, total, failures, inputSha256: createHash('sha256').update(text).digest('hex') };
  });
}

function readSmerfsLog(batch, directory) {
  const lines = readFileSync(join(directory, batch.id + '.log'), 'utf8');
  const read = expression => {
    const value = Number(lines.match(expression)?.[1]);
    if (!Number.isFinite(value)) throw new Error('Salida SMERFS incompleta: ' + batch.id);
    return value;
  };
  if (!lines.includes('SOFTWARE REVISION NUMBER FIVE')) throw new Error('Versión SMERFS inesperada: ' + batch.id);
  return { ...batch, beta0: read(/^\s*BETA0 PARAMETER\s+(\S+)/m), beta1: read(/^\s*BETA1 PARAMETER\s+(\S+)/m),
    expected50: read(/^\s*# OF FAILURES EXPECTED\s+(\S+)/m) };
}

async function main() {
  const history = await collect();
  const directory = process.argv[3] ?? 'reports/smerfs';
  const inputs = batches(history, directory);
  if (process.argv[2] === '--import') {
    console.log(JSON.stringify({ product: 'SMERFS V', release: '1993-09-21', exposureUnit: 'operación',
      horizon: 50, modules: inputs.map(batch => readSmerfsLog(batch, directory)) }, null, 2));
  } else {
    console.log('Entradas para SMERFS V: ' + directory);
  }
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { batches };
