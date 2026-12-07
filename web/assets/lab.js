'use strict';

const config = window.UIDE_LAB;
const form = document.querySelector('[data-quote-form]');
const quoteOutput = document.querySelector('#quote-result');
const runButton = document.querySelector('[data-cotizar]');
const testOutput = document.querySelector('#flow-result');
const importField = document.querySelector('#flow-file');
const expectedFields = { totalCentavos: document.querySelector('#expected-cents'),
  diasHabiles: document.querySelector('#expected-days') };
const reference = { Zona: 'Insular', Peso: 'P5', Servicio: 'Expreso', Embalaje: 'Fragil', Seguro: 'Si' };
let runNumber = 0;

for (const [name, options] of Object.entries(config.factors)) {
  const label = document.createElement('label');
  const select = document.createElement('select');
  label.append(document.createTextNode(name), select);
  select.name = name;
  for (const option of options) select.add(new Option(option === 'Si' ? 'Sí' : option, option));
  select.value = reference[name];
  document.querySelector('#quote-fields').append(label);
}

function input() {
  return Object.fromEntries(new FormData(form));
}

function currentFlow() {
  return { version: 1, id: document.querySelector('#flow-name').value.trim(), pasos: [
    { accion: 'seleccionar', campos: input() }, { accion: 'cotizar' },
    ...Object.entries(expectedFields).map(([campo, field]) => ({ accion: 'verificar', campo, igual: field.valueAsNumber }))
  ] };
}

function readyFlow() {
  if (!document.querySelector('#flow-fields').reportValidity()) return null;
  return currentFlow();
}

async function calculate() {
  const values = input();
  if (!config.http) return window.UIDE_QUOTE(values);
  const response = await fetch('/api/cotizar', { method: 'POST', body: JSON.stringify(values),
    headers: { 'content-type': 'application/json' } });
  if (!response.ok) throw new Error('El servidor rechazó la cotización');
  const data = await response.json();
  if (config.uiFault === 'D07' && values.Embalaje === 'Fragil') data.totalCentavos -= 100;
  if (config.uiFault === 'D08' && values.Servicio === 'Expreso') data.diasHabiles += 1;
  return data;
}

async function run(flow = null) {
  runButton.disabled = true;
  const testButton = document.querySelector('#flow-execute');
  testButton.disabled = true;
  quoteOutput.dataset.state = 'pending';
  quoteOutput.querySelector('[data-total]').textContent = 'Calculando…';
  quoteOutput.querySelector('[data-days]').textContent = '—';
  try {
    const result = await calculate();
    quoteOutput.querySelector('[data-total]').textContent =
      new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(result.totalCentavos / 100);
    quoteOutput.querySelector('[data-days]').textContent = result.diasHabiles;
    quoteOutput.dataset.value = JSON.stringify(result);
    quoteOutput.dataset.state = 'ready';
    if (flow) {
      const failed = flow.pasos.filter(step => step.accion === 'verificar' && step.igual !== result[step.campo]);
      testOutput.textContent = failed.length ? 'Fallida · ' + failed.map(step =>
        (step.campo === 'totalCentavos' ? 'Centavos' : 'Días') + ': se esperaba ' + step.igual
        + ' y se obtuvo ' + result[step.campo]).join(' · ') : 'Aprobada · El precio y el plazo coinciden.';
      testOutput.dataset.state = failed.length ? 'failed' : 'passed';
    }
  } catch (error) {
    quoteOutput.dataset.value = JSON.stringify({ error: error.message });
    quoteOutput.querySelector('[data-total]').textContent = 'Error';
    testOutput.textContent = error.message;
    testOutput.dataset.state = 'failed';
  } finally {
    quoteOutput.dataset.request = String(++runNumber);
    runButton.disabled = false;
    testButton.disabled = false;
  }
}

form.addEventListener('submit', event => { event.preventDefault(); run(); });
document.querySelector('#flow-execute').addEventListener('click', () => {
  const flow = readyFlow();
  if (flow) run(flow);
});
document.querySelector('#flow-export').addEventListener('click', () => {
  const flow = readyFlow();
  if (!flow) return;
  const href = URL.createObjectURL(new Blob([JSON.stringify(flow, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href, download: 'flujo-cotizador.json' });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  testOutput.textContent = 'Flujo guardado. Puedes importarlo o ejecutarlo con npm run codeless.';
  testOutput.dataset.state = 'passed';
});

importField.addEventListener('change', async () => {
  if (!importField.files.length) return;
  try {
    const flow = JSON.parse(await importField.files[0].text());
    const [select, action, ...checks] = flow.pasos ?? [];
    if (flow.version !== 1 || typeof flow.id !== 'string' || !flow.id.trim() || select?.accion !== 'seleccionar'
      || action?.accion !== 'cotizar' || checks.length !== 2
      || !Object.entries(config.factors).every(([name, values]) => values.includes(select.campos?.[name]))
      || !Object.keys(expectedFields).every(name => checks.some(check => check.campo === name
        && check.accion === 'verificar' && Number.isSafeInteger(check.igual) && check.igual >= 0))) {
      throw new Error('El archivo no contiene un flujo de cotización válido.');
    }
    for (const name of Object.keys(config.factors)) form.elements[name].value = select.campos[name];
    for (const check of checks) expectedFields[check.campo].value = check.igual;
    document.querySelector('#flow-name').value = flow.id;
    testOutput.textContent = 'Flujo importado. Ejecuta la prueba para comprobar el resultado.';
    testOutput.dataset.state = 'passed';
  } catch (error) {
    testOutput.textContent = error.message;
    testOutput.dataset.state = 'failed';
  } finally {
    importField.value = '';
  }
});

for (const control of [runButton, importField, document.querySelector('#flow-execute'),
  document.querySelector('#flow-export')]) control.disabled = false;
testOutput.textContent = 'Lista para ejecutar.';
