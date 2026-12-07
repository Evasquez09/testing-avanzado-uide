# Expansión y síntesis de testing avanzado

Evaluación en Contacto con el Docente · Universidad Internacional del Ecuador · 1-SIN-6A

**[Abrir dashboard](https://evasquez09.github.io/testing-avanzado-uide/)** · **[Abrir laboratorio codeless](https://evasquez09.github.io/testing-avanzado-uide/lab.html)** · **[Revisar ejecuciones de GitHub Actions](https://github.com/Evasquez09/testing-avanzado-uide/actions)**

El proyecto conserva el algoritmo de búsqueda binaria de AA1 y el cotizador y el modelo PICT de AA2. El dashboard permite inspeccionar resultados de Jasmine, Istanbul, StrykerJS, ACTS, el estudio comparativo y el pronóstico por módulo. El laboratorio permite crear y ejecutar una prueba desde un formulario e intercambiarla como JSON.

## Ejecutar en local

Usa **Node.js 22.13+ de la rama 22 o Node.js 24**, Git y, para la verificación integral, Chrome/Chromium. Selenium Manager puede obtener el controlador compatible y, cuando corresponda, Chrome for Testing. La primera instalación requiere conexión. La interfaz local y el laboratorio pueden abrirse con solo Node.js.

```bash
git clone https://github.com/Evasquez09/testing-avanzado-uide.git
cd testing-avanzado-uide
npm ci
npm start
```

Abre [http://127.0.0.1:4173](http://127.0.0.1:4173). La muestra inicial corresponde a una ejecución real en el entorno local. Para actualizarla, ejecuta la verificación en otra terminal y vuelve a cargar el dashboard:

```bash
npm run verify
```

En PowerShell, usa `npm.cmd` si tu política de ejecución bloquea `npm.ps1`. Si Chrome está fuera de su ubicación habitual, define `CHROME_BIN` con su ruta. La primera ejecución puede tardar más por la preparación de WebDriver. El servidor escucha en la interfaz local y acepta `PORT` para elegir otro puerto.

### Comandos

| Comando | Resultado |
| --- | --- |
| `npm test` | Jasmine. Unitarias, contratos de consumidor, integración HTTP y propiedades con semilla. |
| `npm run lint` | Análisis estático con ESLint. |
| `npm run coverage` | Informes Istanbul. Puertas globales de 90 % de ramas y 95 % de líneas en el ámbito configurado. |
| `npm run mutation` | StrykerJS con Jasmine sobre el algoritmo de AA1. Puerta de 85 %. |
| `npm run codeless` | Ejecuta el flujo de ejemplo en Chrome con WebDriver. |
| `npm run codeless -- ruta/al/flujo.json` | Ejecuta un flujo exportado desde el laboratorio; un desacuerdo produce código distinto de cero. |
| `npm run study` | Repite la comparación emparejada y escribe `reports/study.json`. |
| `npm run acts` | Genera el diseño con ACTS Basic. Requiere Java 17+ y descarga verificada por SHA-256. |
| `npm run build` | Copia el sitio estático a `reports/site`. El sitio puede abrirse desde `index.html` o publicarse en un servicio de archivos estáticos. |

La verificación local usa la matriz de ACTS de referencia auditada. Para ejecutar también ACTS dentro del pipeline, define `UIDE_USE_ACTS=1` en la terminal antes de `npm run verify`. GitHub Actions lo ejecuta en cada corrida. Para una bifurcación, selecciona **GitHub Actions** como fuente de publicación en la configuración de Pages y ajusta el enlace del repositorio del pie del dashboard.

## Correspondencia con la rúbrica

| Criterio | Implementación y evidencia |
| --- | --- |
| Jasmine híbrido | [Registro, espías y generación tipada](src/framework/hybrid.cjs), [descubrimiento de contratos](spec/integration/discoverySpec.cjs) e [integración HTTP](spec/integration/contracts/) con entorno efímero. |
| Búsqueda binaria | [Original de AA1](src/legacy/busquedaBinaria.js), [propiedades y contratos](spec/binary/), [configuración de Stryker](stryker.config.json). |
| Métricas | [AST de complejidad](src/framework/complexity.cjs), [estabilidad, p95 y cobertura/defectos](src/analysis/metrics.cjs), pestaña **Métricas**. |
| Combinatoria | [Generador por pares, riesgo y regresión logística](src/analysis/combinations.cjs), [ACTS](scripts/acts.cjs), [diseño PICT previo](data/aa2-pict.tsv), pestaña **Combinatoria**. |
| Pipeline integral | [Orquestador](scripts/pipeline.cjs), [workflow](.github/workflows/quality.yml), evidencia HTML/JSON y despliegue tras una ejecución correcta. |
| Pruebas sin código | [Editor de flujos](web/lab.html), [verificación y ejecución](src/codeless.cjs), [ejemplo](data/flujo-ejemplo.json). |
| Comparación | [Ensayo de tres enfoques](src/analysis/study.cjs), [cálculo estadístico](src/analysis/stats.cjs), [supuestos de ROI](data/roi.json), pestaña **Comparación**. |
| Confiabilidad | [Campaña y modelo](src/analysis/reliability.cjs), pestaña **Confiabilidad**, historial auditable en JSON. |

## Interpretación de la evidencia

- **Ámbito de cobertura.** La puerta se aplica al algoritmo, al catálogo consumidor y al cotizador. Stryker muta únicamente la búsqueda de AA1. El control de cobertura frente a detección usa otros nueve defectos pequeños y cinco conjuntos acumulativos.
- **Estabilidad.** Cinco repeticiones de la suite principal con la misma configuración. Un control con reloj simulado cambia la latencia inyectada para demostrar la detección de alternancia. La ciclomática por caso suma decisiones del callback y de funciones locales incluidas en él.
- **Comparación.** Se observan doce escenarios emparejados con Jasmine vía HTTP, Selenium WebDriver vía navegador y el editor codeless local vía navegador. Los tiempos miden construcción automática y primera comprobación con el entorno iniciado. La evidencia de TestCraft corresponde a documentación pública de Perforce. El ROI es un escenario editable, en USD y sin un precio comercial atribuido a TestCraft.
- **Historial.** Dos campañas controladas con semillas generan los registros. La clasificación de riesgo separa ventanas 1–13 y 14–18. El modelo de confiabilidad ajusta el componente Musa–Okumoto de SMERFS y un perfil Poisson inspirado en FREstimate; el ejecutable comercial de SoftRel requiere acceso comercial. La validación retrospectiva usa las ventanas 16–20 y el alcance es experimental.
- **Archivos de evidencia.** `reports/logs/` contiene las salidas de consola. `reports/coverage/` y `reports/mutation/` incluyen HTML y JSON. `reports/history/` conserva los registros de las campañas. `reports/dashboard.json` reúne lo mostrado en la interfaz.

### Contraste con SMERFS V

El proyecto incluye una [corrida de referencia con el ejecutable SMERFS V de 1993](data/smerfs-reference.json) sobre los tres módulos. La vista de confiabilidad muestra la predicción de la herramienta histórica junto con la del ajuste local. El pipeline regenera las entradas y comprueba por SHA-256 que la referencia aplica a ese historial. [Salidas de consola de SMERFS V](data/smerfs/).

Para repetir el contraste, genera los archivos con `node scripts/smerfs.cjs`. En una instalación compatible de [SMERFS V](https://www.slingcode.com/smerfs/downloads/), redirige cada entrada `.in` de `reports/smerfs/` a la entrada estándar del programa y guarda la salida con el mismo nombre y extensión `.log`. Ejecuta `node scripts/smerfs.cjs --import` para extraer los parámetros. Se introduce una unidad ordinal por operación mediante la opción de segundos de CPU del programa. Los dos ajustes usan la misma exposición, con distinto tratamiento de los tiempos entre fallas y los conteos agrupados.

## Continuidad de AA1 y AA2

- [Búsqueda binaria original, commit eee2460](https://github.com/Evasquez09/Investigaci-n-y-Comparaci-n-de-Frameworks/blob/eee246033dcf57fdb38ec63f805569f4e350cd93/busquedaBinaria.js). El contrato original acepta cualquier coincidencia con valores duplicados. El adaptador del catálogo valida claves ordenadas una vez al construir la colección.
- [Cotizador con diseño PICT, commit 0e78ed3](https://github.com/Evasquez09/AA2Dise-o_de_experimentos_y_pruebas_combinatorias/tree/0e78ed3). Los dos archivos de producción heredados se preservan byte a byte. La comprobación del cotizador usa tablas independientes de tarifas y plazos.
- [NIST ACTS](https://csrc.nist.gov/Projects/automated-combinatorial-testing-for-software/downloadable-tools) · [Perforce y TestCraft](https://www.perforce.com/press-releases/perforce-expands-portfolio-testcraft) · [SMERFS](https://doi.org/10.1016/0164-1212(88)90043-X) · [Uso de FREstimate por NASA](https://ntrs.nasa.gov/citations/20230013971).
