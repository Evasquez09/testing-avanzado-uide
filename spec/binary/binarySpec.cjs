const fc = require('fast-check');
const search = require('../../src/legacy/busquedaBinaria.js');
const { createCatalog } = require('../../src/catalog.cjs');
const { caso, typed } = require('../../src/framework/hybrid.cjs');
const { verify } = require('./contract.cjs');

const contract = { module: 'búsqueda', kind: 'contrato' };
const property = { module: 'búsqueda', kind: 'propiedad' };
const unit = { module: 'búsqueda', kind: 'unitaria' };

caso(contract, 'el intervalo progresa y solo lee índices válidos', () => {
  const values = [-9, -1, 0, 4, 7, 18, 90];
  for (const target of [-9, 0, 7, 90, -11, 8, 120]) {
    let reads = 0;
    const observed = new Proxy(values, {
      get(array, key, receiver) {
        if (typeof key === 'string' && /^-?\d+(\.\d+)?$/.test(key)) {
          const index = Number(key);
          if (!Number.isInteger(index) || index < 0 || index >= array.length) {
            throw new RangeError('Índice fuera del intervalo: ' + key);
          }
          if (++reads > 2 * (1 + Math.floor(Math.log2(array.length)))) {
            throw new Error('La búsqueda excedió el máximo de lecturas');
          }
        }
        return Reflect.get(array, key, receiver);
      }
    });
    expect(search(observed, target)).toBe(values.indexOf(target));
  }
});

for (const [name, input, target, expected] of [
  ['vacío', [], 3, -1], ['punto medio', [2, 4, 6, 8, 10], 6, 2],
  ['extremo izquierdo', [2, 4, 6, 8, 10], 2, 0], ['extremo derecho', [2, 4, 6, 8, 10], 10, 4],
  ['solitario presente', [-9], -9, 0], ['solitario ausente', [5], 3, -1],
  ['par, izquierda', [1, 3], 1, 0], ['par, derecha', [1, 3], 3, 1],
  ['ausencia interior', [2, 4, 6, 8], 7, -1], ['ausencia superior', [1, 4], 5, -1],
  ['fracciones finitas', [-1.25, -0.5, 0.625], 0.625, 2]
]) {
  caso(unit, name, () => expect(search(input, target)).toBe(expected));
}

caso(contract, 'duplicados, índice entero y entrada intacta', () => {
  verify(search, Object.freeze([-4, 0, 0, 0, 8]), 0);
  verify(search, Object.freeze([-4, 0, 0, 0, 8]), 3);
  verify(search, Object.freeze([]), 0);
});

caso(contract, 'consumidor valida entradas y aísla sus datos', () => {
  expect(() => createCatalog([{ clave: 3 }, { clave: 2 }])).toThrowError(RangeError);
  expect(() => createCatalog([{ clave: NaN }])).toThrowError(RangeError);
  const source = [{ clave: 7, etiqueta: 'Métricas' }];
  const catalog = createCatalog(source);
  source[0].etiqueta = 'alterada';
  catalog.find(7).etiqueta = 'alterada';
  expect(catalog.find(7)).toEqual({ clave: 7, etiqueta: 'Métricas' });
  expect(catalog.find(4)).toBeNull();
  expect(() => catalog.find(Infinity)).toThrowError(TypeError);
});

typed(property, 'equivalencia con búsqueda lineal', {
  type: 'tuple',
  items: [{ type: 'array', sorted: true, maxLength: 70, items: { type: 'integer', min: -120, max: 120 } },
    { type: 'integer', min: -150, max: 150 }]
}, ([input, target]) => verify(search, Object.freeze(input), target), { numRuns: 450, seed: 39686 });

caso(property, 'éxito garantizado al elegir un elemento presente', () => {
  const data = fc.array(fc.integer({ min: -10, max: 10 }), { minLength: 1, maxLength: 80 })
    .chain(values => fc.tuple(fc.constant(values.sort((a, b) => a - b)), fc.constantFrom(...values)));
  fc.assert(fc.property(data, ([input, target]) => verify(search, Object.freeze(input), target)),
    { seed: 741122, numRuns: 350 });
});

caso(property, 'ausencia garantizada y grandes magnitudes finitas', () => {
  const values = fc.array(fc.double({ noNaN: true, noDefaultInfinity: true }), { maxLength: 45 });
  fc.assert(fc.property(values, data => {
    const source = data.filter(n => n !== Number.MAX_VALUE).sort((a, b) => a - b);
    verify(search, Object.freeze(source), Number.MAX_VALUE);
  }), { seed: 202612, numRuns: 200 });
});
