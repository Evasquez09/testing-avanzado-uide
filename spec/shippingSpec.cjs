const quote = require('../src/legacy/cotizador.cjs');
const { factors, expected } = require('../src/shipping.cjs');
const { caso, typed } = require('../src/framework/hybrid.cjs');

typed({ module: 'cotizador', kind: 'tipos' }, 'tarifa y plazo coinciden con tablas independientes', {
  type: 'object', properties: Object.fromEntries(Object.entries(factors)
    .map(([name, values]) => [name, { type: 'enum', values }]))
}, input => {
  expect(quote(input)).toEqual(expected(input));
}, { numRuns: 300 });

caso({ module: 'cotizador', kind: 'contrato' }, 'rechazo de prototipos, tipos y entradas incompletas', () => {
  const standard = { Zona: 'Quito', Peso: 'P1', Servicio: 'Economico', Embalaje: 'Propio', Seguro: 'No' };
  for (const [name, value] of [['Zona', 'Exterior'], ['Peso', 'P6'], ['Servicio', undefined],
    ['Embalaje', 'toString'], ['Seguro', true]]) {
    expect(() => quote({ ...standard, [name]: value })).toThrowError(RangeError, 'Nivel inválido: ' + name);
  }
  expect(() => quote(null)).toThrowError(RangeError);
});
