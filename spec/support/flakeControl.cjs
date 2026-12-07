const { caso } = require('../../src/framework/hybrid.cjs');

caso({ module: 'control', kind: 'control de inestabilidad' }, 'API simulada completa antes de 8 ms', () => {
  const latency = [2, 16, 3, 14, 4][Number(process.env.UIDE_FLAKE_TRIAL)];
  jasmine.clock().install();
  try {
    let finished = false;
    setTimeout(() => { finished = true; }, latency);
    jasmine.clock().tick(8);
    expect(finished).toBeTrue();
  } finally {
    jasmine.clock().uninstall();
  }
});
