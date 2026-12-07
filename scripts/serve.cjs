const { listen } = require('../src/service.cjs');
const { site } = require('../src/site.cjs');

listen(site(), Number(process.env.PORT ?? 4173)).then(server => {
  console.log('Dashboard: ' + server.url);
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
