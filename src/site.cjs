const { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } = require('node:fs');
const { extname, resolve, sep, join } = require('node:path');
const { api } = require('./service.cjs');
const { factors } = require('./shipping.cjs');

const project = resolve(__dirname, '..');
const web = join(project, 'web');
const quoteSource = readFileSync(join(__dirname, 'legacy/cotizador.cjs'), 'utf8');

function labData(config = {}) {
  return "'use strict';\nwindow.UIDE_LAB = " + JSON.stringify({ factors, ...config }) + ";\n"
    + "window.UIDE_QUOTE = (() => { const module = { exports: {} };\n" + quoteSource + "\nreturn module.exports;\n})();\n";
}

function resultData() {
  for (const file of ['reports/dashboard.json', 'data/reference.json']) {
    try {
      return 'window.UIDE_RESULTS = ' + JSON.stringify(JSON.parse(readFileSync(join(project, file), 'utf8'))) + ';\n';
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return 'window.UIDE_RESULTS = null;\n';
}

const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2'
};

function site({ pricing, uiFault, http = false } = {}) {
  const handler = api({ pricing });
  return async (request, response) => {
    const route = new URL(request.url, 'http://localhost').pathname;
    if (route.startsWith('/api/')) return handler(request, response);
    if (route === '/assets/lab-data.js' || route === '/assets/results.js') {
      response.writeHead(200, { 'content-type': mime['.js'] });
      return response.end(route.endsWith('lab-data.js') ? labData({ http, uiFault }) : resultData());
    }
    try {
      const file = resolve(web, '.' + decodeURIComponent(route === '/' ? '/index.html' : route));
      if (!file.startsWith(web + sep) || !statSync(file).isFile()) throw new Error('Ruta inválida');
      response.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
      return response.end(readFileSync(file));
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Recurso no encontrado');
    }
  };
}

function copySiteFiles(directory, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const source = join(directory, entry.name);
    const target = join(destination, entry.name);
    if (entry.isDirectory()) copySiteFiles(source, target);
    else if (entry.isFile()) writeFileSync(target, readFileSync(source));
  }
}

function build(destination = join(project, 'reports/site')) {
  copySiteFiles(web, destination);
  writeFileSync(join(destination, 'assets/lab-data.js'), labData());
  writeFileSync(join(destination, 'assets/results.js'), resultData());
  return destination;
}

module.exports = { build, site };
