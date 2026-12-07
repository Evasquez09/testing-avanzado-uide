const { join } = require('node:path');
const { discover } = require('../../src/framework/hybrid.cjs');
const { createCatalog } = require('../../src/catalog.cjs');
const { api, listen } = require('../../src/service.cjs');

discover(join(__dirname, 'contracts'), async check => {
  const catalog = createCatalog([
    { clave: 3, etiqueta: 'Árbol' }, { clave: 7, etiqueta: 'Calidad' }, { clave: 13, etiqueta: 'Entrega' }
  ]);
  const service = await listen(api({ catalog }));
  try {
    await check({ catalog, url: service.url });
  } finally {
    await service.close();
  }
});
