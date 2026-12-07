const tarifaZona = { Quito: 300, Sierra: 450, Costa: 500, Amazonia: 650, Insular: 900 };
const tarifaPeso = { P1: 0, P2: 100, P3: 250, P4: 450, P5: 700 };
const tarifaServicio = { Economico: 0, Estandar: 100, Prioritario: 250, Expreso: 400, Programado: 180 };
const diasServicio = { Economico: 5, Estandar: 4, Prioritario: 3, Expreso: 2, Programado: 6 };
const tarifaEmbalaje = { Propio: 0, Caja: 120, Fragil: 250 };
const tarifaSeguro = { No: 0, Si: 150 };

function cotizar(entrada) {
  const tablas = { Zona: tarifaZona, Peso: tarifaPeso, Servicio: tarifaServicio,
    Embalaje: tarifaEmbalaje, Seguro: tarifaSeguro };

  for (const [factor, tarifas] of Object.entries(tablas)) {
    const valor = entrada?.[factor];
    if (typeof valor !== 'string' || !Object.hasOwn(tarifas, valor)) {
      throw new RangeError(`Nivel inválido: ${factor}`);
    }
  }

  const { Zona, Peso, Servicio, Embalaje, Seguro } = entrada;
  let totalCentavos = tarifaZona[Zona] + tarifaPeso[Peso] + tarifaServicio[Servicio]
    + tarifaEmbalaje[Embalaje] + tarifaSeguro[Seguro];
  const diasHabiles = diasServicio[Servicio] + (Zona === 'Insular' ? 2 : 0);

  if (Zona === 'Insular' && Servicio === 'Expreso') totalCentavos += 300;
  if (Embalaje === 'Fragil' && (Peso === 'P4' || Peso === 'P5')) totalCentavos += 200;
  return { totalCentavos, diasHabiles };
}

module.exports = cotizar;
