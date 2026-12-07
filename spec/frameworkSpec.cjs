const { caso, spy, typed } = require('../src/framework/hybrid.cjs');
const { complexity } = require('../src/framework/complexity.cjs');
const meta = { module: 'framework', kind: 'unitaria' };

caso(meta, 'ciclomática de un callback con ramas y lógica', () => {
  const measured = complexity((a, b) => {
    if (a && b) return 1;
    return b ? 2 : 0;
  });
  expect(measured).toBe(4);
});

caso(meta, 'espía registra receptor, valores y excepciones', async () => {
  const target = { base: 2, call(number) { return this.base + number; } };
  const trace = spy(target, 'call')
    .when(n => n === 3, async n => n * 2)
    .when(n => n === 4, () => { throw new Error('control'); });
  expect(target.call(1)).toBe(3);
  expect(await target.call(3)).toBe(6);
  expect(() => target.call(4)).toThrowError('control');
  expect(trace.events[0].receiver).toBe(target);
  expect(trace.events.map(event => event.state)).toEqual(['returned', 'resolved', 'threw']);
});

typed({ module: 'framework', kind: 'tipos' }, 'generador de objetos y enumeraciones', {
  type: 'object', properties: {
    habilitado: { type: 'boolean' }, etiqueta: { type: 'string', maxLength: 8 },
    zona: { type: 'enum', values: ['Quito', 'Costa'] },
    importe: { type: 'integer', min: 0, max: 20 }
  }
}, value => {
  expect(typeof value.habilitado).toBe('boolean');
  expect(value.etiqueta.length).toBeLessThanOrEqual(8);
  expect(['Quito', 'Costa']).toContain(value.zona);
  expect(value.importe).toBeGreaterThanOrEqual(0);
});
