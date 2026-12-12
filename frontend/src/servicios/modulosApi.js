import { api } from './api.js';

export const obtenerEquipo = signal => api('/agendas/equipo', { signal });
export const crearMasivas = datos => api('/agendas/masivas', { method: 'POST', body: JSON.stringify(datos) });
export const devolverMasivas = (ids, observacion) => api('/agendas/devolucion-masiva', {
  method: 'POST', body: JSON.stringify({ ids, observacion }),
});
export const obtenerHistorial = (id, signal) => api(`/agendas/${id}/historial`, { signal });
export const obtenerPdf = (id, signal) => api(`/agendas/${id}/pdf`, { signal, archivo: true });
export const obtenerNotificaciones = signal => api('/notificaciones', { signal });
export const marcarLeida = id => api(`/notificaciones/${id}/leer`, { method: 'PATCH' });
export const obtenerLegalizaciones = signal => api('/legalizaciones', { signal });
