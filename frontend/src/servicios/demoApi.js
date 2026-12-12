// Este adaptador simula respuestas de API dentro del navegador; no es un backend.
// Sus importes son ejemplos de interfaz y no corresponden a tarifas institucionales.
const CLAVE_SESION = 'sical-react-demo-sesion';
const CLAVE_DATOS = 'sical-react-demo-datos';
const municipios = [
  { id_municipio: '1', nombre: 'Palmira', departamento: 'Valle del Cauca', activo: true },
  { id_municipio: '2', nombre: 'Candelaria', departamento: 'Valle del Cauca', activo: true },
  { id_municipio: '3', nombre: 'Cali', departamento: 'Valle del Cauca', activo: true },
  { id_municipio: '4', nombre: 'El Cerrito', departamento: 'Valle del Cauca', activo: true },
];
const usuarios = {
  'luna@sena.edu.co': { documento: 'DEMO-1', nombre: 'Luna', apellidos: 'Demostración', rol: 'comisionado', tipo: 'funcionario' },
  'contratista@sena.edu.co': { documento: 'DEMO-6', nombre: 'Andrea', apellidos: 'Demostración', rol: 'comisionado', tipo: 'contratista' },
  'carlos@sena.edu.co': { documento: 'DEMO-2', nombre: 'Carlos', apellidos: 'Demostración', rol: 'supervisor' },
  'admin@sena.edu.co': { documento: 'DEMO-3', nombre: 'Admin', apellidos: 'Demostración', rol: 'administrador' },
  'viaticos@sena.edu.co': { documento: 'DEMO-4', nombre: 'Viáticos', apellidos: 'Demostración', rol: 'viaticos' },
  'subdirector@sena.edu.co': { documento: 'DEMO-5', nombre: 'Subdirección', apellidos: 'Demostración', rol: 'subdirector' },
};

// Leer JSON protegido permite recuperarse de datos locales incompletos sin romper la pantalla.
function leer(almacen, clave, defecto) {
  try { return JSON.parse(almacen.getItem(clave)) ?? defecto; } catch { return defecto; }
}

// Los fallos tienen el mismo formato que espera el cliente HTTP de la aplicación.
function errorDemo(status, mensaje) { throw Object.assign(new Error(mensaje), { status }); }

// Un pequeño almacén local permite recargar un borrador durante la demostración.
function datosLocales() {
  return leer(localStorage, CLAVE_DATOS, { agendas: {}, perfiles: {}, municipios, transportes: [], supervisores: [], 'ordenadores-gasto': [] });
}

// La simulación se llama únicamente cuando VITE_MODO_DEMO está activado.
export async function demoApi(path, options = {}) {
  if (options.signal?.aborted) throw new DOMException('Consulta cancelada.', 'AbortError');
  const metodo = options.method || 'GET';
  const cuerpo = options.body ? JSON.parse(options.body) : {};
  const sesion = leer(sessionStorage, CLAVE_SESION, null) || leer(localStorage, CLAVE_SESION, null);
  if (path === '/auth/ingresar') {
    const correo = String(cuerpo.correo || '').trim().toLowerCase();
    if (!usuarios[correo] || cuerpo.clave !== 'Demo2026!') errorDemo(401, 'En la demo usa uno de los correos de ejemplo y la contraseña Demo2026!');
    const usuario = { ...usuarios[correo], correo };
    sessionStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_SESION);
    (cuerpo.mantenerSesion ? localStorage : sessionStorage).setItem(CLAVE_SESION, JSON.stringify(usuario));
    return { usuario };
  }
  if (path === '/auth/salir') {
    sessionStorage.removeItem(CLAVE_SESION);
    localStorage.removeItem(CLAVE_SESION);
    return { mensaje: 'Sesión de demostración cerrada.' };
  }
  if (!sesion) errorDemo(401, 'Inicia sesión para abrir la demostración.');
  if (path === '/auth/yo') return { usuario: sesion };
  const datos = datosLocales();
  if (path === '/perfil') {
    const perfil = datos.perfiles[sesion.documento] ?? {
      nombre: sesion.nombre, apellidos: sesion.apellidos, telefono: '',
      correo: sesion.correo, tipo: sesion.tipo, firma: '',
      contrato: sesion.tipo === 'contratista'
        ? { numero: 'CBI-DEMO-001', anio: '2026', vencimiento: '2026-12-31', objeto: 'Apoyar actividades de formación.' }
        : null,
      obligaciones: sesion.tipo === 'contratista'
        ? ['Apoyar jornadas de formación.', 'Preparar materiales de clase.', 'Registrar la asistencia.', 'Elaborar informes de actividades.']
          .map((texto, indice) => ({ id: String(indice + 1), texto }))
        : [],
    };
    if (metodo === 'GET') return perfil;
    datos.perfiles[sesion.documento] = { ...cuerpo, correo: perfil.correo, tipo: perfil.tipo };
    localStorage.setItem(CLAVE_DATOS, JSON.stringify(datos));
    return datos.perfiles[sesion.documento];
  }
  if (path === '/agendas/borradores') {
    return Object.values(datos.agendas).filter(agenda => agenda.propietario === sesion.documento);
  }
  if (path === '/agendas/configuracion') return {
    municipios: datos.municipios.filter(item => item.activo),
    regionales: ['Dirección General', 'Regional Valle del Cauca'],
    dependencias: ['Centro de Biotecnología Industrial, Palmira', 'Otra dependencia'],
    ordenador: datos['ordenadores-gasto'].find(item => item.activo) ?? { nombre: 'Ordenador de demostración', cargo: 'Subdirección de centro' },
  };
  if (path === '/agendas/liquidacion/preview') {
    // Estas cantidades existen solo para comprobar cómo reacciona la interfaz.
    const ejemplos = { terrestre: 10000, aereo: 25000, fluvial: 15000 };
    const conceptos = (cuerpo.dias || []).map(dia => ({
      fecha: dia.fecha,
      concepto: cuerpo.usaVehiculoSena ? 'Peajes de ejemplo · vehículo SENA' : `Transporte de ejemplo · ${dia.ida.medio}`,
      cantidad: 1,
      valorUnitario: cuerpo.usaVehiculoSena ? 7000 : ejemplos[dia.ida.medio] || 0,
      subtotal: cuerpo.usaVehiculoSena ? 7000 : ejemplos[dia.ida.medio] || 0,
    }));
    return { moneda: 'COP', demo: true, conceptos, total: conceptos.reduce((suma, item) => suma + item.subtotal, 0) };
  }
  if ((['/agendas/funcionario', '/agendas/contratista'].includes(path) && metodo === 'POST') || (/^\/agendas\/[^/]+$/.test(path) && metodo === 'PUT')) {
    if (sesion.rol !== 'comisionado') errorDemo(403, 'Esta demostración de agenda corresponde al rol comisionado.');
    const id = metodo === 'POST' ? crypto.randomUUID() : path.split('/').at(-1);
    const anterior = datos.agendas[id];
    if (metodo === 'PUT' && !anterior) errorDemo(404, 'Este borrador ya no está disponible.');
    if (anterior && anterior.propietario !== sesion.documento) errorDemo(403, 'Este borrador pertenece a otra cuenta.');
    const tipo = anterior?.tipo ?? path.split('/').at(-1);
    if (tipo !== sesion.tipo) errorDemo(403, 'Usa el formulario correspondiente a tu perfil.');
    datos.agendas[id] = { ...cuerpo, id, tipo, estado: 'Borrador', propietario: sesion.documento };
    localStorage.setItem(CLAVE_DATOS, JSON.stringify(datos));
    return { id, mensaje: 'Borrador guardado únicamente en este navegador.', agenda: datos.agendas[id] };
  }
  if (/^\/agendas\/[^/]+$/.test(path) && metodo === 'GET') {
    const agenda = datos.agendas[path.split('/').at(-1)];
    if (!agenda) errorDemo(404, 'No se encontró este borrador en la demostración local.');
    if (agenda.propietario !== sesion.documento) errorDemo(403, 'Este borrador pertenece a otro usuario de demostración.');
    return { agenda };
  }
  if (path.startsWith('/admin/')) {
    if (sesion.rol !== 'administrador') errorDemo(403, 'Esta pantalla corresponde al administrador.');
    if (path.startsWith('/admin/usuarios')) return Object.entries(usuarios).filter(([, usuario]) => path.includes(usuario.rol)).map(([correo, usuario]) => ({ documento_usuario: usuario.documento, nombres: usuario.nombre, apellidos: usuario.apellidos, correo }));
    const [, , recurso, id] = path.split('/');
    const claves = { municipios: 'id_municipio', transportes: 'id_valor_transporte', supervisores: 'id_supervisor', 'ordenadores-gasto': 'id_ordenador' };
    if (!claves[recurso]) errorDemo(404, 'Catálogo no disponible en la demo.');
    if (metodo === 'GET') return datos[recurso];
    const clave = claves[recurso];
    if (metodo === 'DELETE') datos[recurso] = datos[recurso].filter(item => String(item[clave]) !== id);
    else {
      const registro = { ...cuerpo, [clave]: id || crypto.randomUUID() };
      const usuario = Object.values(usuarios).find(item => item.documento === cuerpo.documento_usuario);
      if (usuario) Object.assign(registro, { nombres: usuario.nombre, nombre: [usuario.nombre, usuario.apellidos].join(' '), apellidos: usuario.apellidos,
        correo: Object.keys(usuarios).find(correo => usuarios[correo] === usuario) });
      if (recurso === 'transportes') {
        registro.municipio = datos.municipios.find(item => String(item.id_municipio) === cuerpo.id_municipio)?.nombre;
        registro.municipio_origen = datos.municipios.find(item => String(item.id_municipio) === cuerpo.id_municipio_origen)?.nombre;
      }
      if (recurso === 'ordenadores-gasto' && registro.activo) {
        datos[recurso] = datos[recurso].map(item => ({ ...item, activo: false }));
      }
      datos[recurso] = id ? datos[recurso].map(item => String(item[clave]) === id ? registro : item) : [...datos[recurso], registro];
    }
    localStorage.setItem(CLAVE_DATOS, JSON.stringify(datos));
    return { mensaje: 'Cambio guardado en la demostración local.' };
  }
  errorDemo(404, 'Esta operación no forma parte de la demostración del frontend.');
}
