const search = require('./legacy/busquedaBinaria.js');

function createCatalog(entries) {
  const snapshot = entries.map(row => ({ clave: row.clave, etiqueta: row.etiqueta }));
  const keys = snapshot.map(row => row.clave);
  for (let i = 0; i < keys.length; i++) {
    if (!Number.isFinite(keys[i]) || (i > 0 && keys[i] < keys[i - 1])) {
      throw new RangeError('Claves numéricas finitas en orden ascendente');
    }
  }

  return {
    find(target) {
      if (!Number.isFinite(target)) throw new TypeError('Objetivo numérico finito');
      const index = search(keys, target);
      return index < 0 ? null : { ...snapshot[index] };
    }
  };
}

module.exports = { createCatalog };
