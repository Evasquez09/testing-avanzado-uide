function verify(search, array, target) {
  // La precondición pertenece al consumidor. Se verifica la poscondición para el dominio válido.
  const before = array.slice();
  const index = search(array, target);
  const exists = before.includes(target);
  expect(array).toEqual(before);
  expect(Number.isInteger(index)).toBeTrue();
  if (exists) {
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(before.length);
    expect(before[index] === target).toBeTrue();
  } else {
    expect(index).toBe(-1);
  }
}

module.exports = { verify };
