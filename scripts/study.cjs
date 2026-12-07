const { mkdirSync, writeFileSync } = require('node:fs');
const { compare } = require('../src/analysis/study.cjs');

compare().then(result => {
  mkdirSync('reports', { recursive: true });
  writeFileSync('reports/study.json', JSON.stringify(result, null, 2) + '\n');
  console.table(result.summaries.map(row => ({
    herramienta: row.label, arranqueMs: row.development.mean.toFixed(2),
    mantenimientoMs: row.maintenance.mean.toFixed(2), defectos: row.detected.length,
    roi: row.roi.roi.toFixed(2) + '%'
  })));
}).catch(error => { console.error(error.stack); process.exitCode = 1; });
