const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const factorText = readFileSync(join(__dirname, '../data/factores.txt'), 'utf8').trim();
const factors = Object.fromEntries(factorText.split(/\r?\n/).map(line => {
  const [name, levels] = line.split(': ');
  return [name, levels.split(', ')];
}));
const keys = Object.keys(factors);

const zonaServicio = [
  [300, 400, 550, 700, 480], [450, 550, 700, 850, 630], [500, 600, 750, 900, 680],
  [650, 750, 900, 1050, 830], [900, 1000, 1150, 1600, 1080]
];
const pesoEmbalaje = [[0, 120, 250], [100, 220, 350], [250, 370, 500],
  [450, 570, 900], [700, 820, 1150]];
const plazo = [[5, 4, 3, 2, 6], [7, 6, 5, 4, 8]];

function expected(input) {
  const [zone, weight, service, packing, insurance] = keys.map(name => factors[name].indexOf(input[name]));
  return {
    totalCentavos: zonaServicio[zone][service] + pesoEmbalaje[weight][packing] + [0, 150][insurance],
    diasHabiles: plazo[Number(zone === 4)][service]
  };
}

const hits = {
  insular: row => row.Zona === 'Insular',
  heavy: row => row.Peso === 'P4' || row.Peso === 'P5',
  express: row => row.Servicio === 'Expreso',
  fragile: row => row.Embalaje === 'Fragil',
  insured: row => row.Seguro === 'Si',
  remoteSchedule: row => row.Zona === 'Amazonia' && row.Servicio === 'Programado'
};

const faults = [
  { id: 'D01', label: 'Recargo Insular + Expreso', applies: r => hits.insular(r) && hits.express(r), cents: -300 },
  { id: 'D02', label: 'Recargo frágil con peso alto', applies: r => hits.heavy(r) && hits.fragile(r), cents: -200 },
  { id: 'D03', label: 'Seguro omitido', applies: hits.insured, cents: -150 },
  { id: 'D04', label: 'Plazo insular', applies: hits.insular, days: -2 },
  { id: 'D05', label: 'Plazo programado en Amazonía', applies: hits.remoteSchedule, days: -1 },
  { id: 'D06', label: 'Triple interacción insular', applies: r => hits.insular(r) && hits.express(r) && hits.insured(r), cents: 90 },
  { id: 'D07', label: 'Visualización del precio frágil', applies: hits.fragile, cents: -100, ui: true },
  { id: 'D08', label: 'Visualización del plazo exprés', applies: hits.express, days: 1, ui: true }
];

function inject(result, row, active) {
  return active.reduce((output, fault) => {
    if (!fault.applies(row)) return output;
    return {
      totalCentavos: output.totalCentavos + (fault.cents ?? 0),
      diasHabiles: output.diasHabiles + (fault.days ?? 0)
    };
  }, result);
}

module.exports = { factors, keys, expected, hits, faults, inject };
