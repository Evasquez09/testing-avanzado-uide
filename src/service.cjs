const { createServer } = require('node:http');
const quote = require('./legacy/cotizador.cjs');
const { createCatalog } = require('./catalog.cjs');

const sample = [{ clave: -4, etiqueta: 'Archivo' }, { clave: 2, etiqueta: 'Pruebas' },
  { clave: 7, etiqueta: 'Métricas' }];

function json(response, status, data) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function requestJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 16384) throw new RangeError('Cuerpo demasiado grande');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function api({ catalog = createCatalog(sample), pricing = quote } = {}) {
  return async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (request.method === 'GET' && url.pathname === '/api/busqueda') {
        const raw = url.searchParams.get('objetivo');
        const number = raw?.trim() ? Number(raw) : NaN;
        if (!Number.isFinite(number)) return json(response, 400, { codigo: 'OBJETIVO_INVALIDO' });
        const item = await catalog.find(number);
        return item === null ? json(response, 404, { codigo: 'NO_ENCONTRADO' }) : json(response, 200, item);
      }
      if (request.method === 'POST' && url.pathname === '/api/cotizar') {
        const result = await pricing(await requestJson(request));
        return json(response, 200, result);
      }
      return json(response, 404, { codigo: 'RUTA_DESCONOCIDA' });
    } catch (error) {
      if (error instanceof RangeError || error instanceof SyntaxError) {
        return json(response, 400, { codigo: 'ENTRADA_INVALIDA' });
      }
      return json(response, 500, { codigo: 'ERROR_INTERNO' });
    }
  };
}

async function listen(handler, port = 0) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
  };
}

module.exports = { api, listen };
