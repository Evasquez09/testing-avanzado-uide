const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { browser } = require('../src/browser.cjs');
const { execute, validate } = require('../src/codeless.cjs');
const { listen } = require('../src/service.cjs');
const { site } = require('../src/site.cjs');

async function main() {
  const file = process.argv[2] ?? join(__dirname, '../data/flujo-ejemplo.json');
  const flow = validate(JSON.parse(readFileSync(file, 'utf8')));
  const local = await listen(site({ http: true }));
  try {
    const driver = await browser();
    try {
      const ok = await execute(driver, local.url, flow);
      console.log(flow.id + (ok ? ' · APROBADA' : ' · FALLIDA'));
      if (!ok) process.exitCode = 1;
    } finally {
      await driver.quit();
    }
  } finally {
    await local.close();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
