const { readdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const fc = require('fast-check');
const { complexity } = require('./complexity.cjs');

const registry = new Map();

function caso(meta, name, fn) {
  const title = '[' + meta.module + '/' + meta.kind + '] ' + name;
  if (registry.has(title)) throw new Error('Prueba duplicada: ' + title);
  registry.set(title, { ...meta, complexity: complexity(fn) });
  it(title, fn);
}

function spy(target, method) {
  const original = target[method];
  if (typeof original !== 'function') throw new TypeError('Se requiere un método');
  const interception = spyOn(target, method);
  const handlers = [];
  const events = [];
  let fallback = original;

  interception.and.callFake(function (...args) {
    const event = { args, receiver: this, state: 'pending' };
    events.push(event);
    try {
      const action = handlers.find(handler => handler.match(...args))?.run ?? fallback;
      const value = action.apply(this, args);
      if (value && typeof value.then === 'function') {
        return Promise.resolve(value).then(
          result => { Object.assign(event, { state: 'resolved', value: result }); return result; },
          error => { Object.assign(event, { state: 'rejected', error }); throw error; }
        );
      }
      Object.assign(event, { state: 'returned', value });
      return value;
    } catch (error) {
      Object.assign(event, { state: 'threw', error });
      throw error;
    }
  });

  return {
    events,
    calls: interception.calls,
    when(match, run) { handlers.push({ match, run }); return this; },
    otherwise(run) { fallback = run; return this; }
  };
}

function fromType(schema) {
  switch (schema.type) {
    case 'integer': return fc.integer({ min: schema.min ?? -1000, max: schema.max ?? 1000 });
    case 'number': return fc.double({ noNaN: true, noDefaultInfinity: true });
    case 'string': return fc.string({ maxLength: schema.maxLength ?? 20 });
    case 'boolean': return fc.boolean();
    case 'enum': return fc.constantFrom(...schema.values);
    case 'array': {
      const array = fc.array(fromType(schema.items), { maxLength: schema.maxLength ?? 32 });
      return schema.sorted ? array.map(values => values.sort((a, b) => a - b)) : array;
    }
    case 'tuple': return fc.tuple(...schema.items.map(fromType));
    case 'object': {
      const properties = Object.fromEntries(Object.entries(schema.properties)
        .map(([name, type]) => [name, fromType(type)]));
      return fc.record(properties);
    }
    default: throw new TypeError('Tipo sin generador: ' + schema.type);
  }
}

function typed(meta, name, schema, check, options = {}) {
  const property = fc.asyncProperty(fromType(schema), check);
  caso(meta, name, async () => {
    await fc.assert(property, { seed: 39686, numRuns: 200, ...options });
  });
  // La lógica de la propiedad pertenece a la prueba, aunque fast-check la invoque.
  registry.get('[' + meta.module + '/' + meta.kind + '] ' + name).complexity += complexity(check) - 1;
}

function discover(directory, fixture) {
  const modules = readdirSync(directory).filter(name => name.endsWith('.contract.cjs')).sort();
  if (!modules.length) throw new Error('El directorio de integración no contiene contratos');
  for (const name of modules) {
    const contract = require(resolve(join(directory, name)));
    caso({ module: contract.module, kind: 'integración' }, contract.id, async () => {
      await fixture(contract.check);
    });
    registry.get('[' + contract.module + '/integración] ' + contract.id).complexity +=
      complexity(contract.check) - 1;
  }
}

module.exports = { caso, spy, fromType, typed, discover, registry };
