const { spy } = require('../../../src/framework/hybrid.cjs');

module.exports = {
  id: 'GET /api/busqueda: estados, contrato JSON y dependencia asíncrona',
  module: 'API',
  async check({ catalog, url }) {
    const trace = spy(catalog, 'find')
      .when(n => n === 99, async () => ({ clave: 99, etiqueta: 'Remoto' }))
      .when(n => n === 500, async () => { throw new Error('Servicio de catálogo indisponible'); });

    const request = async query => {
      const response = await fetch(url + '/api/busqueda' + query);
      expect(response.headers.get('content-type')).toMatch(/^application\/json/);
      return { status: response.status, body: await response.json() };
    };

    expect(await request('?objetivo=7')).toEqual({ status: 200, body: { clave: 7, etiqueta: 'Calidad' } });
    expect(await request('?objetivo=8')).toEqual({ status: 404, body: { codigo: 'NO_ENCONTRADO' } });
    expect(await request('?objetivo=99')).toEqual({ status: 200, body: { clave: 99, etiqueta: 'Remoto' } });
    expect(await request('?objetivo=500')).toEqual({ status: 500, body: { codigo: 'ERROR_INTERNO' } });
    expect(await request('?objetivo=%20')).toEqual({ status: 400, body: { codigo: 'OBJETIVO_INVALIDO' } });
    expect(await request('')).toEqual({ status: 400, body: { codigo: 'OBJETIVO_INVALIDO' } });
    expect(trace.events.map(event => [event.args[0], event.state])).toEqual([
      [7, 'returned'], [8, 'returned'], [99, 'resolved'], [500, 'rejected']
    ]);
    expect(trace.calls.count()).toBe(4);
  }
};
