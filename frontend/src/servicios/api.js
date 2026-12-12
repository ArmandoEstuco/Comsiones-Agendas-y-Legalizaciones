import { demoApi } from './demoApi.js';
import { MODO_DEMO } from '../config/modo.js';

const API_BASE_URL = '/api';
const CLAVE_TOKEN = 'sical-jwt';

export function guardarToken(token, mantenerSesion) {
  eliminarToken();
  const almacen = mantenerSesion ? localStorage : sessionStorage;
  almacen.setItem(CLAVE_TOKEN, token);
}

export function eliminarToken() {
  sessionStorage.removeItem(CLAVE_TOKEN);
  localStorage.removeItem(CLAVE_TOKEN);
}

function leerToken() {
  return sessionStorage.getItem(CLAVE_TOKEN) || localStorage.getItem(CLAVE_TOKEN);
}

export function hayToken() {
  return Boolean(leerToken());
}

function errorHttp(status, payload) {
  const mensaje =
    status >= 500
      ? 'El servidor no pudo completar la solicitud.'
      : payload?.mensaje || payload?.error || 'No fue posible completar la solicitud.';
  return Object.assign(new Error(mensaje), {
    status,
    detalles: payload?.errores || payload?.detalles,
  });
}

export async function api(ruta, opciones = {}) {
  if (MODO_DEMO) return demoApi(ruta, opciones);

  const token = leerToken();
  const encabezados = new Headers(opciones.headers || {});
  encabezados.set('Accept', opciones.archivo ? 'application/pdf' : 'application/json');
  if (
    opciones.body &&
    !(opciones.body instanceof FormData) &&
    !encabezados.has('Content-Type')
  ) {
    encabezados.set('Content-Type', 'application/json');
  }
  if (token && ruta !== '/auth/login') {
    encabezados.set('Authorization', `Bearer ${token}`);
  }

  let respuesta;
  try {
    respuesta = await fetch(`${API_BASE_URL}${ruta}`, {
      method: opciones.method || 'GET',
      headers: encabezados,
      body: opciones.body,
      signal: opciones.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('No fue posible conectarse con Flask. Comprueba que el servidor esté disponible.');
  }

  let payload = null;
  if (respuesta.ok && opciones.archivo) {
    if (!respuesta.headers.get('Content-Type')?.startsWith('application/pdf'))
      throw new Error('El servidor no devolvió un archivo PDF.');
    const disposition = respuesta.headers.get('Content-Disposition') || '';
    const nombre = disposition.match(/filename="?([^";]+)"?/i)?.[1]?.replace(/[/\\]/g, '_');
    return { blob: await respuesta.blob(), nombre };
  }
  if (respuesta.status !== 204) {
    try {
      payload = await respuesta.json();
    } catch {
      payload = null;
    }
  }
  if (!respuesta.ok) {
    if (
      !['/auth/login', '/auth/ingresar'].includes(ruta) &&
      (respuesta.status === 401 || (respuesta.status === 422 && token && payload?.msg && !payload?.mensaje))
    ) {
      window.dispatchEvent(new Event('sical:sesion-expirada'));
    }
    throw errorHttp(respuesta.status, payload);
  }

  return payload;
}
