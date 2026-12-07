'use strict';

const data = window.UIDE_RESULTS;
const statusNode = document.querySelector('#state');
const formatter = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const fmt = number => Number.isFinite(number) ? formatter.format(number) : '—';
const percent = number => fmt(number) + ' %';
const seconds = ms => ms >= 1000 ? fmt(ms / 1000) + ' s' : fmt(ms) + ' ms';
const escape = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const pill = (label, tone = 'neutral') => '<span class="pill ' + tone + '">' + escape(label) + '</span>';
const view = name => document.querySelector('#view-' + name);

function table(headers, rows) {
  const columns = headers.map(label => '<th scope="col">' + escape(label) + '</th>').join('');
  const body = rows.map(row => '<tr>' + row.map((cell, i) => i === 0
    ? '<th scope="row">' + cell + '</th>' : '<td>' + cell + '</td>').join('') + '</tr>').join('');
  return '<div class="table-shell" tabindex="0"><table><thead><tr>' + columns + '</tr></thead><tbody>'
    + (body || '<tr><td colspan="' + headers.length + '">No hay resultados para este filtro.</td></tr>')
    + '</tbody></table></div>';
}

function bars(rows, max = 100) {
  return '<div class="chart is-wide">' + rows.map(row => (
    '<div class="bar-row"><span>' + escape(row.label) + '</span><div class="bar-track" aria-hidden="true">'
    + '<div class="bar-fill' + (row.secondary ? ' secondary' : '') + '" style="width:'
    + Math.min(100, Math.max(0, row.value * 100 / max)) + '%"></div></div><span class="bar-value">'
    + escape(row.display ?? percent(row.value)) + '</span></div>'
  )).join('') + '</div>';
}

function card(label, value, detail, accent = false) {
  return '<article class="metric' + (accent ? ' feature' : '') + '"><p class="metric-label">' + escape(label)
    + '</p><strong>' + escape(value) + '</strong><p class="subtle">' + escape(detail) + '</p></article>';
}

function panel(title, detail, body, id = '') {
  return '<article class="panel"' + (id ? ' id="' + id + '"' : '') + '><div class="panel-head"><div><h2>'
    + escape(title) + '</h2>' + (detail ? '<p class="subtle">' + escape(detail) + '</p>' : '') + '</div></div>'
    + body + '</article>';
}

function download() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'evidencias-testing-uide.json' });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function overview() {
  const { suite, metrics, combinations, stages } = data;
  const summary = combinations.summary;
  const branch = metrics.coverage.total.branches;
  const four = card('Pruebas Jasmine', suite.passed + '/' + suite.total, 'Suite con cobertura', true)
    + card('Cobertura de ramas', percent(branch.pct), branch.covered + ' de ' + branch.total + ' salidas instrumentadas')
    + card('Puntuación de mutación', percent(metrics.mutation.score), metrics.mutation.total + ' variantes de StrykerJS')
    + card('Pares cubiertos', summary.pairs + '/' + summary.totalPairs, summary.cases + ' casos en el diseño priorizado');
  const scope = Object.entries(metrics.coverage).filter(([key]) => key !== 'total').map(([path, value]) => ({
    label: ({ 'busquedaBinaria.js': 'Búsqueda binaria', 'cotizador.cjs': 'Cotizador AA2',
      'catalog.cjs': 'Catálogo' })[path.split(/[/\\]/).at(-1)] ?? path,
    value: value.branches.pct
  }));
  const pipeline = '<ul class="stage-list">' + stages.map(stage => '<li><span class="stage-icon" aria-label="Aprobada">✓</span>'
    + '<span>' + escape(stage.name) + '</span><time>' + escape(seconds(stage.durationMs)) + '</time></li>').join('') + '</ul>';
  const coverage = bars(scope)
    + '<p class="caption">Istanbul midió tres archivos. La detección de defectos se evalúa aparte con mutantes y fallas sembradas.</p>'
    + '<p class="caption"><a href="#metricas">Consultar tiempo, estabilidad y mutantes →</a></p>';
  const body = '<div class="metric-grid">' + four + '</div><div class="split">'
    + panel('Cobertura de ramas por archivo', 'Jasmine con instrumentación de Istanbul', coverage)
    + panel('Pipeline de verificación', stages.length + ' etapas completadas', pipeline) + '</div>';
  view('resumen').innerHTML = body + '<div class="toolbar"><button type="button" class="button secondary" id="download">Descargar resultados JSON ↓</button>'
    + '<a class="button secondary" href="#confiabilidad">Consultar proyecciones</a></div>';
  document.querySelector('#download').addEventListener('click', download);
}

function metrics() {
  const quality = data.metrics;
  const modules = [...new Set(quality.specs.map(row => row.module))];
  const selectors = '<div class="toolbar"><label>Módulo<select id="spec-module"><option value="">Todos</option>'
    + modules.map(name => '<option>' + escape(name) + '</option>').join('') + '</select></label>'
    + '<label>Estabilidad<select id="spec-flaky"><option value="">Todas</option><option value="flaky">Inestables</option>'
    + '<option value="clean">Solo suite principal</option></select></label>'
    + '<label>Orden<select id="spec-order"><option value="time">Duración p95</option><option value="complexity">'
    + 'Complejidad</option><option value="name">Nombre de prueba</option></select></label></div>';
  const points = quality.curve.points.map(row => [
    escape(row.label), fmt(row.size), percent(row.pct), row.detected.length + '/' + quality.curve.totalDefects
  ]);
  const survivors = quality.mutation.survivors.map(row => [fmt(row.line), escape(row.mutator), escape(row.replacement)]);
  const curves = '<div class="split even">'
    + panel('Cobertura y defectos sembrados', 'Cinco conjuntos acumulativos · r = ' + fmt(quality.curve.pearson),
      table(['Conjunto', 'Casos', 'Ramas', 'Detectados'], points)
      + '<p class="caption">Las filas acumulan los casos anteriores. La correlación es descriptiva.</p>')
    + panel('Mutación con StrykerJS', 'Ámbito: búsqueda binaria de AA1',
      Object.entries(quality.mutation.byStatus).map(([name, count]) => pill(name + ' · ' + count,
        name === 'Killed' ? 'good' : name === 'Survived' ? 'warn' : 'neutral')).join(' ')
      + (survivors.length ? '<div class="spacer">' + table(['Línea', 'Operador', 'Cambio'], survivors) + '</div>' : ''))
    + '</div>';
  view('metricas').innerHTML = curves + panel('Complejidad, tiempo y estabilidad',
    'Cinco ejecuciones · El control tiene latencia inducida y se identifica por separado.',
    selectors + '<div class="spacer" id="spec-rows" aria-live="polite"></div>');
  const refresh = () => {
    const module = document.querySelector('#spec-module').value;
    const mode = document.querySelector('#spec-flaky').value;
    const order = document.querySelector('#spec-order').value;
    const filtered = quality.specs.filter(row => (!module || row.module === module)
      && (!mode || (mode === 'flaky' ? row.flaky : !row.control)));
    filtered.sort((a, b) => order === 'time' ? b.p95Ms - a.p95Ms
      : order === 'complexity' ? b.complexity - a.complexity : a.title.localeCompare(b.title, 'es'));
    document.querySelector('#spec-rows').innerHTML = table(['Prueba', 'Complejidad', 'Mediana', 'p95', 'Aprobadas', 'Estado'],
      filtered.map(row => [escape(row.title), fmt(row.complexity), seconds(row.medianMs), seconds(row.p95Ms),
        row.passed + '/' + row.runs, row.flaky ? pill(row.control ? 'Inestable · control' : 'Inestable', 'warn')
          : pill(row.failed ? 'Fallida' : 'Estable', row.failed ? 'bad' : 'good')]));
  };
  ['spec-module', 'spec-flaky', 'spec-order'].forEach(id => document.querySelector('#' + id).addEventListener('change', refresh));
  refresh();
}

function combination() {
  const comparison = data.combinations;
  const { summary, pict, acts, results } = comparison;
  const candidates = table(['Método', 'Casos', 'Pares', 'Ternas'], [
    ['Generador adaptativo', summary], ['PICT de AA2', pict], ['ACTS Basic', acts]
  ].map(([name, row]) => [name, fmt(row.cases), row.pairs + '/' + row.totalPairs, row.triples + '/' + row.totalTriples]));
  const learning = '<div class="chart-legend"><span>Brier del modelo <b>' + fmt(comparison.brier)
    + '</b></span><span>Brier base <b>' + fmt(comparison.brierBase) + '</b></span></div>'
    + bars([
      { label: 'Impacto + modelo', value: comparison.learnedFound, display: String(comparison.learnedFound) },
      { label: 'Solo impacto', value: comparison.staticFound, display: String(comparison.staticFound), secondary: true }
    ], Math.max(comparison.learnedFound, comparison.staticFound, 1))
    + '<p class="caption">Fallos descubiertos en las primeras ' + comparison.budget + ' de ' + comparison.holdout
    + ' observaciones de validación temporal.</p>';
  const matrix = '<div class="toolbar"><label>Zona<select id="case-zone"><option value="">Todas</option>'
    + [...new Set(results.map(row => row.input.Zona))].sort().map(name => '<option>' + escape(name) + '</option>').join('')
    + '</select></label><label>Impacto mínimo<select id="case-risk"><option value="1">1 · Todos</option><option>2</option>'
    + '<option>3</option><option>4</option><option>5</option></select></label></div>'
    + '<p class="caption" id="case-count" role="status"></p><div class="spacer" id="case-rows"></div>';
  view('combinatoria').innerHTML = '<div class="split even">'
    + panel('Diseños por pares', 'Espacio exhaustivo: ' + summary.exhaustive + ' configuraciones', candidates
      + '<p class="caption">ACTS ' + (comparison.actsFresh ? 'ejecutado en este pipeline.' : 'contrastado con una matriz de referencia.') + '</p>')
    + panel('Validación del riesgo', comparison.training + ' observaciones de entrenamiento', learning) + '</div>'
    + panel('Casos en orden de ejecución', 'Prioridad = 60 % impacto normalizado + 40 % probabilidad estimada.', matrix);
  const refresh = () => {
    const zone = document.querySelector('#case-zone').value;
    const min = Number(document.querySelector('#case-risk').value);
    const filtered = results.filter(row => (!zone || row.input.Zona === zone) && row.impact >= min);
    document.querySelector('#case-count').textContent = filtered.length + ' de ' + results.length + ' casos visibles';
    document.querySelector('#case-rows').innerHTML = table(
      ['Zona', 'Peso', 'Servicio', 'Embalaje', 'Seguro', 'Impacto', 'Prob. fallo', 'Prioridad', 'Centavos', 'Días', 'Estado'],
      filtered.map(row => [row.input.Zona, row.input.Peso, row.input.Servicio, row.input.Embalaje, row.input.Seguro]
        .map(escape).concat(fmt(row.impact), percent(row.probability * 100), percent(row.risk * 100), fmt(row.actual.totalCentavos),
          fmt(row.actual.diasHabiles), row.passed ? pill('Aprobada', 'good') : pill('Fallida', 'bad'))));
  };
  ['case-zone', 'case-risk'].forEach(id => document.querySelector('#' + id).addEventListener('change', refresh));
  refresh();
}

function lineChart(canvas, history, validation) {
  const width = Math.max(canvas.clientWidth, 248);
  const height = 231;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const max = Math.ceil(Math.max(1, ...history.map(row => row.failures), ...validation.map(row => row.predicted)) / 4) * 4;
  const x = index => 30 + (width - 50) * (index - 1) / 19;
  const y = value => 12 + (height - 44) * (1 - value / max);
  ctx.font = '12px "Segoe UI", sans-serif';
  const styles = getComputedStyle(document.documentElement);
  ctx.strokeStyle = styles.getPropertyValue('--line');
  ctx.fillStyle = styles.getPropertyValue('--muted');
  for (let level = 0; level <= 4; level++) {
    const value = max * level / 4;
    ctx.beginPath();
    ctx.moveTo(x(1), y(value));
    ctx.lineTo(x(20), y(value));
    ctx.stroke();
    ctx.fillText(value, 5, y(value) + 4);
  }
  for (const index of [1, 5, 10, 15, 20]) ctx.fillText(index, x(index) - 4, height - 8);
  for (const [rows, column, color, dash] of [
    [history, 'failures', '--chart', []], [validation, 'predicted', '--warn', [5, 4]]
  ]) {
    ctx.beginPath();
    ctx.strokeStyle = styles.getPropertyValue(color);
    ctx.lineWidth = 2.5;
    ctx.setLineDash(dash);
    rows.forEach((row, i) => i ? ctx.lineTo(x(row.window), y(row[column])) : ctx.moveTo(x(row.window), y(row[column])));
    ctx.stroke();
  }
}

let drawReliability = () => {};

function reliability() {
  const forecast = data.reliability;
  const historicalTool = forecast.smerfs;
  const contrast = historicalTool
    ? '<details class="spacer"><summary>Contraste con SMERFS V · 50 operaciones</summary><div class="spacer">'
      + table(['Módulo', 'SMERFS V', 'Modelo logarítmico local'], historicalTool.modules.map(row => {
        const own = forecast.modules.find(item => item.module === row.module);
        const local = own.predictions.find(item => item.exposure === historicalTool.horizon);
        return [escape(row.module), row.expected50.toFixed(4).replace('.', ','), fmt(local.log)];
      })) + '<p class="caption">Salida del ejecutable histórico con los intervalos exactos entre fallas. '
      + 'El modelo local se ajusta sobre los conteos de cada ventana.</p></div></details>'
    : '';
  view('confiabilidad').innerHTML = panel('Pronóstico por módulo', 'Observaciones de una campaña experimental con fallas inducidas.',
    '<div class="toolbar"><label>Horizonte de operaciones<select id="horizon">'
    + forecast.horizons.map(n => '<option' + (n === 50 ? ' selected' : '') + '>' + n + '</option>').join('')
    + '</select></label><label>Módulo del historial<select id="forecast-module">'
    + forecast.modules.map(row => '<option>' + escape(row.module) + '</option>').join('') + '</select></label></div>'
    + '<div class="spacer" id="forecast-results" aria-live="polite"></div>')
    + '<div class="split even">' + panel('Fallos por ventana', 'Pronóstico retrospectivo de un paso, ventanas 16–20.',
      '<canvas class="timeline" id="history-chart" role="img" aria-label="Evolución de los fallos del módulo. Valores detallados en la tabla inferior."></canvas>'
      + '<p class="chart-legend"><span><i class="legend-line"></i> Observados</span><span><i class="legend-line fitted"></i> Estimados</span></p>'
      + '<details class="spacer"><summary>Consultar observaciones y pronósticos</summary><div class="spacer" id="forecast-history"></div></details>')
    + panel('Validación temporal', 'Error absoluto medio en la predicción del número de fallos.',
      bars([
        { label: 'Combinado', value: forecast.mae.combined, display: fmt(forecast.mae.combined) },
        { label: 'Poisson logarítmico', value: forecast.mae.log, display: fmt(forecast.mae.log), secondary: true },
        { label: 'Perfil Poisson', value: forecast.mae.profile, display: fmt(forecast.mae.profile), secondary: true },
        { label: 'Tasa reciente', value: forecast.mae.baseline, display: fmt(forecast.mae.baseline), secondary: true }
      ], Math.max(...Object.values(forecast.mae)))
      + '<p class="caption">Calibración: ventanas 13–15. Prueba: 16–20. El intervalo del 90 % está condicionado a las tasas ajustadas.</p>'
      + contrast) + '</div>';
  const refresh = () => {
    const count = Number(document.querySelector('#horizon').value);
    document.querySelector('#forecast-results').innerHTML = table(
      ['Módulo', 'Complejidad', 'Operaciones críticas', 'Fallos esperados', 'Intervalo 90 %', 'P(0 fallos)'],
      forecast.modules.map(row => {
        const pred = row.predictions.find(point => point.exposure === count);
        return [escape(row.module), fmt(row.complexity), percent(row.criticalShare * 100),
          fmt(pred.lambda), pred.lower + '–' + pred.upper, pill(percent(pred.reliability * 100), 'neutral')];
      }));
    const module = document.querySelector('#forecast-module').value;
    const history = forecast.history.filter(row => row.module === module);
    const validation = forecast.backtest.filter(row => row.module === module);
    document.querySelector('#forecast-history').innerHTML = table(['Ventana', 'Operaciones', 'Fallos', 'Estimados'],
      history.map(row => [fmt(row.window), fmt(row.exposure), fmt(row.failures),
        fmt(validation.find(v => v.window === row.window)?.predicted)]));
    drawReliability = () => {
      const canvas = document.querySelector('#history-chart');
      if (!view('confiabilidad').hidden) lineChart(canvas, history, validation);
    };
    drawReliability();
  };
  ['horizon', 'forecast-module'].forEach(id => document.querySelector('#' + id).addEventListener('change', refresh));
  window.addEventListener('resize', () => drawReliability());
  refresh();
}

function study() {
  const comparison = data.study;
  const summaries = comparison.summaries;
  const labels = Object.fromEntries(summaries.map(row => [row.id, row.label]));
  const notes = 'TestCraft se evaluó por documentación. Las mediciones codeless corresponden al laboratorio local.';
  view('comparacion').innerHTML = panel('Estudio comparativo', notes, table(
    ['Herramienta', 'Canal', 'Desarrollo (ms)', 'Mant. (ms)', 'Líneas cambiadas', 'Defectos únicos', 'ROI USD a 6 meses'],
    summaries.map(row => [escape(row.label), escape(row.channel), fmt(row.development.mean), fmt(row.maintenance.mean),
      fmt(row.editedLines), row.detected.length + '/' + comparison.faults.length, percent(row.roi.roi)]))
    + '<p class="caption">Doce escenarios emparejados. El tiempo incluye preparar el caso y comprobarlo, con el navegador iniciado. '
    + 'El ROI usa supuestos de horas y costes en data/roi.json.</p>')
    + '<div class="split even">' + panel('Dispersión y correlación', 'Varianza muestral en ms² y Pearson entre ambos tiempos.',
      table(['Herramienta', 'Var. desarrollo', 'Var. mant.', 'r'], summaries.map(row => [escape(row.label),
        fmt(row.development.variance), fmt(row.maintenance.variance), fmt(row.timeCorrelation)])))
    + panel('ROI según frecuencia', 'Costo de revisión, mantenimiento y preparación incluidos.',
      table(['Herramienta', ...comparison.assumptions.sensitivityRuns.map(n => n + ' corridas/sem.')],
        summaries.map(row => [escape(row.label), ...row.sensitivity.map(item => percent(item.roi))]))) + '</div>'
    + panel('Hipótesis emparejadas', 'Permutación bilateral exacta por bloque · ajuste de Holm sobre nueve contrastes.',
      table(['Métrica', 'Herramientas', 'Diferencia media', 'p ajustado'], comparison.tests.map(row => [
        escape(({ developmentMs: 'Desarrollo', maintenanceMs: 'Mantenimiento', detected: 'Defectos por escenario' })[row.field]),
        escape(labels[row.a] + ' / ' + labels[row.b]), fmt(row.difference), fmtP(row.adjustedP)
      ])))
    + panel('Defectos detectados', 'Ocho fallas sembradas por separado en el cotizador o su interfaz.',
      table(['Variante', 'Canal', ...summaries.map(row => row.label)], comparison.faults.map(row =>
        [escape(row.id + ' · ' + row.label), escape(row.channel), ...summaries.map(tool => tool.detected.includes(row.id)
          ? pill('Detectado', 'good') : pill('Sin detección'))])));
}

function fmtP(value) {
  return value.toFixed(4).replace('.', ',');
}

function show() {
  const key = location.hash.slice(1);
  const selected = ['resumen', 'metricas', 'combinatoria', 'confiabilidad', 'comparacion'].includes(key) ? key : 'resumen';
  for (const link of document.querySelectorAll('[data-view]')) {
    const active = link.dataset.view === selected;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    view(link.dataset.view).hidden = !active;
  }
  if (selected === 'confiabilidad') drawReliability();
}

if (data?.version === 1) {
  try {
    overview();
    metrics();
    combination();
    reliability();
    study();
    const stamp = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' });
    document.querySelector('#run-stamp').textContent = 'Última verificación · ' + stamp.format(new Date(data.generated));
    statusNode.hidden = true;
    show();
    window.addEventListener('hashchange', show);
  } catch (error) {
    statusNode.textContent = 'Los resultados no se pudieron leer. Vuelve a ejecutar npm run verify.';
    statusNode.dataset.state = 'failed';
    console.error(error);
  }
} else {
  statusNode.textContent = 'Aún no hay resultados. Ejecuta npm run verify para generarlos.';
  statusNode.dataset.state = 'failed';
}
