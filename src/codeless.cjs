const { factors } = require('./shipping.cjs');
const { openLab, selectValues, submit } = require('./browser.cjs');

function flowFor(id, input, expected) {
  return { version: 1, id, pasos: [
    { accion: 'seleccionar', campos: input },
    { accion: 'cotizar' },
    { accion: 'verificar', campo: 'totalCentavos', igual: expected.totalCentavos },
    { accion: 'verificar', campo: 'diasHabiles', igual: expected.diasHabiles }
  ] };
}

function validate(flow) {
  if (flow?.version !== 1 || typeof flow.id !== 'string' || !flow.id.trim() || !Array.isArray(flow.pasos)) {
    throw new TypeError('Flujo sin versión, identificador o pasos válidos');
  }
  const [select, action, ...checks] = flow.pasos;
  if (select?.accion !== 'seleccionar' || action?.accion !== 'cotizar' || checks.length !== 2) {
    throw new TypeError('Se requiere seleccionar, cotizar y verificar ambos campos');
  }
  if (!select.campos || Object.keys(select.campos).length !== Object.keys(factors).length
      || Object.entries(factors).some(([field, levels]) => !levels.includes(select.campos[field]))) {
    throw new TypeError('Niveles de entrada inválidos');
  }
  const checkNames = new Set(checks.map(check => check.campo));
  if (checkNames.size !== 2 || !checkNames.has('totalCentavos') || !checkNames.has('diasHabiles')
      || checks.some(check => check.accion !== 'verificar' || !Number.isSafeInteger(check.igual) || check.igual < 0)) {
    throw new TypeError('El oráculo debe declarar centavos y días enteros sin signo');
  }
  return flow;
}

async function execute(driver, url, flow) {
  const [select, , ...checks] = validate(flow).pasos;
  await openLab(driver, url);
  await selectValues(driver, select.campos);
  const result = await submit(driver);
  return checks.every(check => result[check.campo] === check.igual);
}

module.exports = { execute, flowFor, validate };
