const { createHash } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const { factors, keys } = require('../src/shipping.cjs');

const jarUrl = 'https://csrc.nist.gov/csrc/media/Projects/automated-combinatorial-testing-for-software/documents/acts_basic_1.0%203.jar';
const sha = '8efe3cdd5847135381b1daba9e8d57d0d013d00b0b2a7c15dd7c4255f0fb1242';

function parseMatrix(raw) {
  const [columns, ...rows] = raw.trim().split(/\r?\n/).filter(line => !line.startsWith('#'))
    .map(line => line.split(','));
  if (columns.join(',') !== keys.join(',') || !rows.length || rows.some(row => row.length !== keys.length
      || row.some((value, i) => !factors[keys[i]].includes(value)))) throw new Error('Matriz ACTS inválida');
  return rows.map(row => Object.fromEntries(row.map((value, i) => [keys[i], value])));
}

async function runActs() {
  mkdirSync('tools-cache', { recursive: true });
  mkdirSync('reports', { recursive: true });
  const jar = join('tools-cache', 'acts-basic.jar');
  let bytes;
  try {
    bytes = readFileSync(jar);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch(jarUrl, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error('Descarga ACTS devolvió HTTP ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(bytes).digest('hex') !== sha) throw new Error('SHA-256 de ACTS inesperado');
  writeFileSync(jar, bytes);
  const input = join('reports', 'acts-model.txt');
  const output = join('reports', 'acts.csv');
  writeFileSync(input, '[System]\nName: CotizadorAA2\n[Parameter]\n' + Object.entries(factors)
    .map(([name, levels]) => name + ' (enum): ' + levels.join(', ')).join('\n') + '\n');
  const stdout = execFileSync('java', ['-Ddoi=2', '-Doutput=csv', '-jar', jar, input, output],
    { encoding: 'utf8', timeout: 30000 });
  writeFileSync(join('reports', 'acts.log'), stdout);
  return parseMatrix(readFileSync(output, 'utf8'));
}

if (require.main === module) {
  runActs().then(rows => console.log('ACTS · ' + rows.length + ' casos generados'))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { runActs, parseMatrix };
