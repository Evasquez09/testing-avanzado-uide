function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function variance(values) {
  if (values.length < 2) return null;
  const center = mean(values);
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / (values.length - 1);
}

function quantile(values, fraction) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const index = (ordered.length - 1) * fraction;
  return ordered[Math.floor(index)] + (ordered[Math.ceil(index)] - ordered[Math.floor(index)]) * (index % 1);
}

function pearson(x, y) {
  if (x.length < 2 || x.length !== y.length) return null;
  const centerX = mean(x);
  const centerY = mean(y);
  const covariance = x.reduce((sum, value, i) => sum + (value - centerX) * (y[i] - centerY), 0);
  const scale = Math.sqrt(variance(x) * variance(y)) * (x.length - 1);
  return scale ? covariance / scale : null;
}

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffle(values, draw) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function pairedTest(left, right, seed = 1994) {
  const differences = left.map((value, i) => value - right[i]);
  const observed = mean(differences);
  const draw = random(seed);
  let extreme = 0;
  const exact = differences.length <= 16;
  const total = exact ? 2 ** differences.length : 20000;
  for (let mask = 0; mask < total; mask++) {
    const sum = differences.reduce((value, delta, i) => {
      const sign = exact ? ((mask >> i) & 1) : draw() >= 0.5;
      return value + (sign ? delta : -delta);
    }, 0);
    if (Math.abs(sum / differences.length) >= Math.abs(observed) - 1e-10) extreme++;
  }
  return { difference: observed, p: exact ? extreme / total : (extreme + 1) / (total + 1), exact };
}

function adjustHolm(tests) {
  let floor = 0;
  return [...tests].sort((a, b) => a.p - b.p).map((test, i) => {
    floor = Math.min(1, Math.max(floor, test.p * (tests.length - i)));
    return { ...test, adjustedP: floor };
  });
}

module.exports = { mean, variance, quantile, pearson, random, shuffle, pairedTest, adjustHolm };
