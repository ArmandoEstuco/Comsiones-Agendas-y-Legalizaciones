// Estas pruebas comprueban la lógica del frontend sin necesitar servidor ni PostgreSQL.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevaAgenda, fechasDelRango, sincronizarDias, copiarActividades, validarAgenda, construirSolicitud, saleDespuesDelMediodia, normalizarLiquidacion } from '../src/agendas/modeloAgenda.js';

// Crea una agenda corta y completa que sirve como base para las variaciones de cada caso.
function agendaValida() {
  const agenda = { ...nuevaAgenda({ nombre: 'Prueba', documento: 'DEMO' }, '1'), direccionRegional: 'Regional de ejemplo', dependencia: 'Centro de ejemplo', destinoId: '2', fechaInicio: '2026-11-23', fechaFin: '2026-11-25', horaSalida: '08:00', objetivo: 'Realizar una actividad de prueba' };
  agenda.dias = sincronizarDias(agenda).map(dia => ({ ...dia, actividades: dia.actividades.map(actividad => ({ ...actividad, horaInicio: '09:00', horaFin: '10:00', descripcion: 'Actividad de ejemplo' })) }));
  return agenda;
}

test('Un rango de tres días produce exactamente tres tarjetas', () => {
  assert.deepEqual(fechasDelRango('2026-11-23', '2026-11-25'), ['2026-11-23', '2026-11-24', '2026-11-25']);
  assert.equal(fechasDelRango('2026-11-25', '2026-11-23').length, 0);
  assert.equal(fechasDelRango('2026-02-30', '2026-03-02').length, 0);
});

test('Las fechas incluyen los cambios de mes y los años bisiestos', () => {
  assert.deepEqual(fechasDelRango('2028-02-28', '2028-03-01'), ['2028-02-28', '2028-02-29', '2028-03-01']);
});

test('Ampliar fechas conserva por fecha las actividades escritas', () => {
  const agenda = agendaValida();
  const dias = sincronizarDias({ ...agenda, fechaFin: '2026-11-26' });
  assert.equal(dias.length, 4);
  assert.equal(dias[0].actividades[0].descripcion, 'Actividad de ejemplo');
  assert.equal(dias[3].actividades[0].descripcion, '');
});

test('Copiar actividades permite editar la copia sin modificar el día anterior', () => {
  const original = agendaValida().dias[0].actividades;
  const copia = copiarActividades(original);
  copia[0].descripcion = 'Texto distinto';
  assert.notEqual(copia[0].idLocal, original[0].idLocal);
  assert.equal(original[0].descripcion, 'Actividad de ejemplo');
});

test('Las justificaciones se exigen únicamente cuando aplican', () => {
  const agenda = agendaValida();
  assert.deepEqual(validarAgenda(agenda), {});
  assert.equal(saleDespuesDelMediodia('12:00'), false);
  assert.equal(saleDespuesDelMediodia('12:01'), true);
  const errores = validarAgenda({ ...agenda, horaSalida: '13:00', viajaSolo: true });
  assert.ok(errores.justificacionSalidaTarde);
  assert.ok(errores.justificacionPersonaUnica);
});

test('El horario de una actividad debe tener inicio anterior al final', () => {
  const agenda = agendaValida();
  agenda.dias[0].actividades[0].horaFin = '08:00';
  assert.ok(validarAgenda(agenda)[agenda.dias[0].actividades[0].idLocal]);
});

test('La solicitud no envía IDs locales ni metadatos del servidor', () => {
  const agenda = { ...agendaValida(), id: '1', estado: 'Borrador', propietario: 'OTRO' };
  const solicitud = construirSolicitud(agenda);
  assert.equal(solicitud.id, undefined);
  assert.equal(solicitud.propietario, undefined);
  assert.equal(solicitud.dias[0].actividades[0].idLocal, undefined);
  assert.equal(solicitud.justificacionSalidaTarde, null);
});

test('El modo de vehículo SENA se incluye en el contrato sin un importe inventado', () => {
  const solicitud = construirSolicitud({ ...agendaValida(), usaVehiculoSena: true });
  assert.equal(solicitud.usaVehiculoSena, true);
  assert.equal(solicitud.total, undefined);
});

test('Una liquidación válida admite importes decimales recibidos como texto', () => {
  const datos = normalizarLiquidacion({ moneda: 'COP', conceptos: [{ cantidad: '1', valorUnitario: '12000.50', subtotal: '12000.50' }], total: '12000.50' });
  assert.equal(datos.total, 12000.50);
});

test('La pantalla rechaza una liquidación incompleta o con un total inconsistente', () => {
  assert.throws(() => normalizarLiquidacion({ moneda: 'COP', conceptos: [], total: 50 }));
  assert.throws(() => normalizarLiquidacion({ moneda: 'COP', conceptos: [], total: null }));
  assert.throws(() => normalizarLiquidacion({ moneda: 'USD', conceptos: [], total: 0 }));
});
test('El aporte de terceros se descuenta al comprobar el total', () => {
  const respuesta = {
    moneda: 'COP',
    conceptos: [{ cantidad: '1', valorUnitario: '150.00', subtotal: '150.00' }],
    aporteTerceroAplicado: '30.00',
    total: '120.00',
  };
  assert.equal(normalizarLiquidacion(respuesta).total, 120);
  assert.throws(() => normalizarLiquidacion({ ...respuesta, total: '150.00' }));
});
