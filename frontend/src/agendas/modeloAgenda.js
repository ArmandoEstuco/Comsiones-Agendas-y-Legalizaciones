// Este módulo contiene las operaciones de la pantalla; no calcula tarifas oficiales.
// Trabajar con fechas UTC evita que una zona horaria cambie el día del viaje.
const UN_DIA = 86400000;

// Devuelve una fecha válida o null cuando el texto no representa un día real.
function leerFecha(texto) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto || '')) return null;
  const fecha = new Date(`${texto}T00:00:00.000Z`);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto ? fecha : null;
}

// Genera fechas inclusivas: del 23 al 25 produce tres tarjetas, no dos.
export function fechasDelRango(inicio, fin) {
  const desde = leerFecha(inicio);
  const hasta = leerFecha(fin);
  if (!desde || !hasta || hasta < desde) return [];
  const cantidad = Math.round((hasta - desde) / UN_DIA) + 1;
  if (cantidad > 366) return []; // Evita crear miles de tarjetas por una fecha escrita por error.
  return Array.from({ length: cantidad }, (_, indice) => new Date(desde.getTime() + indice * UN_DIA).toISOString().slice(0, 10));
}

// Usa la fecha local para el campo de elaboración; no representa una fecha de servidor.
export function hoyLocal() {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

// Cada actividad tiene un identificador propio para poder editarla y eliminarla.
export function nuevaActividad() {
  return { idLocal: crypto.randomUUID(), horaInicio: '', horaFin: '', descripcion: '' };
}

// La copia es independiente: cambiar mañana no modifica las actividades de hoy.
export function copiarActividades(actividades) {
  return actividades.map(actividad => ({ ...actividad, idLocal: crypto.randomUUID() }));
}

// Prepara el formulario sin inventar datos personales, municipios ni valores de transporte.
export function nuevaAgenda(usuario = {}, origenId = '') {
  return {
    tipoAgenda: 'funcionario',
    nombreComisionado: [usuario.nombre, usuario.apellidos].filter(Boolean).join(' '),
    documentoComisionado: usuario.documento || '',
    fechaElaboracion: hoyLocal(),
    direccionRegional: '',
    dependencia: '',
    destinoId: '',
    entidadDestino: '',
    contactoDestino: '',
    fechaInicio: '',
    fechaFin: '',
    horaSalida: '',
    objetivo: '',
    viajaSolo: false,
    justificacionPersonaUnica: '',
    justificacionSalidaTarde: '',
    usaVehiculoSena: false,
    observaciones: '',
    origenId,
    dias: [],
  };
}

// Conserva por fecha las tarjetas existentes cuando se amplía o reduce el rango.
export function sincronizarDias(agenda) {
  const fechas = fechasDelRango(agenda.fechaInicio, agenda.fechaFin);
  if (!fechas.length) return agenda.dias;
  return fechas.map(fecha => agenda.dias.find(dia => dia.fecha === fecha) || {
    fecha,
    ida: { origenId: agenda.origenId, destinoId: agenda.destinoId, medio: 'terrestre' },
    regreso: { origenId: agenda.destinoId, destinoId: agenda.origenId, medio: 'terrestre' },
    actividades: [nuevaActividad()],
  });
}

// Solo una salida posterior a las 12:00 necesita la justificación de este sprint.
export const saleDespuesDelMediodia = hora => /^\d{2}:\d{2}$/.test(hora || '') && hora > '12:00';

// Revisa lo que puede corregirse en el formulario antes de llamar al servidor.
export function validarAgenda(agenda) {
  const errores = {};
  for (const campo of ['direccionRegional', 'dependencia', 'destinoId', 'fechaInicio', 'fechaFin', 'horaSalida', 'objetivo']) {
    if (!String(agenda[campo] || '').trim()) errores[campo] = 'Completa este campo.';
  }
  const fechas = fechasDelRango(agenda.fechaInicio, agenda.fechaFin);
  if (!fechas.length) errores.fechas = 'Revisa las fechas: el final debe ser igual o posterior al inicio y el rango no puede superar 366 días.';
  const primeraPalabra = String(agenda.objetivo || '').trim().split(/\s+/)[0].toLowerCase();
  if (primeraPalabra && !/(ar|er|ir)$/u.test(primeraPalabra.replace(/[,.;:]$/, '')))
    errores.objetivo = 'El objetivo debe comenzar con un verbo en infinitivo.';
  if (saleDespuesDelMediodia(agenda.horaSalida) && !agenda.justificacionSalidaTarde.trim()) errores.justificacionSalidaTarde = 'Explica por qué necesitas salir después de las 12:00.';
  if (agenda.viajaSolo && !agenda.justificacionPersonaUnica.trim()) errores.justificacionPersonaUnica = 'Explica por qué debe desplazarse una sola persona.';
  if (!agenda.dias.length || agenda.dias.map(dia => dia.fecha).join() !== fechas.join()) errores.dias = 'El detalle diario debe coincidir con las fechas del viaje.';
  agenda.dias.forEach(dia => {
    for (const tramo of ['ida', 'regreso']) {
      if (!dia[tramo].origenId || !dia[tramo].destinoId) errores[`${dia.fecha}.${tramo}`] = 'Selecciona el origen y el destino de este trayecto.';
      if (!['terrestre', 'aereo', 'fluvial'].includes(dia[tramo].medio)) errores[`${dia.fecha}.${tramo}`] = 'Selecciona un medio de transporte válido.';
    }
    if (!dia.actividades.length) errores[`${dia.fecha}.actividades`] = 'Agrega al menos una actividad.';
    dia.actividades.forEach(actividad => {
      if (!actividad.descripcion.trim() || !actividad.horaInicio || !actividad.horaFin || actividad.horaFin <= actividad.horaInicio) errores[actividad.idLocal] = 'Escribe la actividad y un horario cuyo final sea posterior al inicio.';
    });
  });
  return errores;
}

// El servidor recibe un documento claro y sin los IDs temporales de las actividades.
export function construirSolicitud(agenda) {
  const { id, tipo, estado, propietario, ...datosEditables } = agenda;
  return {
    ...datosEditables,
    justificacionSalidaTarde: saleDespuesDelMediodia(agenda.horaSalida) ? agenda.justificacionSalidaTarde.trim() : null,
    justificacionPersonaUnica: agenda.viajaSolo ? agenda.justificacionPersonaUnica.trim() : null,
    dias: agenda.dias.map(dia => ({ ...dia, actividades: dia.actividades.map(({ idLocal, ...actividad }) => actividad) })),
  };
}

// El texto de una fecha se muestra en español sin cambiar su día por la zona horaria.
export const fechaLegible = fecha => new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${fecha}T00:00:00Z`));

// Comprobar la respuesta evita mostrar NaN, totales desactualizados o datos incompletos.
export function normalizarLiquidacion(respuesta) {
  function importe(valor) {
    if (!['number', 'string'].includes(typeof valor) || String(valor).trim() === '' || !Number.isFinite(Number(valor)) || Number(valor) < 0) throw new Error('La liquidación recibida tiene valores incompletos.');
    return Number(valor);
  }
  if (!respuesta || respuesta.moneda !== 'COP' || !Array.isArray(respuesta.conceptos)) throw new Error('No se pudo interpretar la liquidación recibida.');
  const conceptos = respuesta.conceptos.map(item => ({ ...item, cantidad: importe(item.cantidad), valorUnitario: importe(item.valorUnitario), subtotal: importe(item.subtotal) }));
  const total = importe(respuesta.total);
  const aporte = respuesta.aporteTerceroAplicado === undefined ? 0 : importe(respuesta.aporteTerceroAplicado);
  if (Math.abs(conceptos.reduce((suma, item) => suma + item.subtotal, 0) - aporte - total) > 0.01) throw new Error('El total recibido no coincide con sus conceptos. Solicita revisar la liquidación.');
  return { ...respuesta, conceptos, total };
}
