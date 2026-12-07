const { writeFileSync } = require('node:fs');
const { registry } = require('../../src/framework/hybrid.cjs');

const out = process.env.UIDE_SPEC_REPORT;
if (out) {
  const specs = [];
  jasmine.getEnv().addReporter({
    specDone(result) {
      const title = result.fullName;
      const key = [...registry.keys()].find(name => title.endsWith(name));
      specs.push({
        title, ...registry.get(key),
        status: result.status,
        durationMs: result.duration ?? null,
        failures: result.failedExpectations.map(failure => failure.message)
      });
    },
    jasmineDone(result) {
      writeFileSync(out, JSON.stringify({ specs, status: result.overallStatus }, null, 2) + '\n');
    }
  });
}
