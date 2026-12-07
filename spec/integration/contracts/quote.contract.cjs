module.exports = {
  id: 'POST /api/cotizar: cliente AA2 consume centavos y días enteros',
  module: 'API',
  async check({ url }) {
    const send = body => fetch(url + '/api/cotizar', { method: 'POST',
      headers: { 'content-type': 'application/json' }, body });

    const fixture = { Zona: 'Insular', Peso: 'P5', Servicio: 'Expreso', Embalaje: 'Fragil', Seguro: 'Si' };
    const accepted = await send(JSON.stringify(fixture));
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ totalCentavos: 2900, diasHabiles: 4 });
    const rejected = await send(JSON.stringify({ ...fixture, Peso: 'P6' }));
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({ codigo: 'ENTRADA_INVALIDA' });
    const broken = await send('{');
    expect(broken.status).toBe(400);
    expect(await broken.json()).toEqual({ codigo: 'ENTRADA_INVALIDA' });
  }
};
