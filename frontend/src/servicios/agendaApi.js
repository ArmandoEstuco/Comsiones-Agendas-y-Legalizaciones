// Este archivo reúne las llamadas del Sprint 4 para facilitar el trabajo del backend.
import { api } from './api';
import { normalizarLiquidacion } from '../agendas/modeloAgenda';

// Carga los municipios activos y el ordenador vigente que mostrará el formulario.
export const cargarConfiguracionAgenda = signal => api('/agendas/configuracion', { signal });

// Solicita una liquidación previa; la pantalla nunca fija un importe oficial por su cuenta.
export const consultarLiquidacion = async (agenda, signal) => normalizarLiquidacion(await api('/agendas/liquidacion/preview', {
  method: 'POST',
  body: JSON.stringify(agenda),
  signal,
}));

// Guarda datos y detalle diario como una sola solicitud para que el backend use una transacción.
export const guardarAgendaFuncionario = (agenda, id) => api(id ? `/agendas/${id}` : '/agendas/funcionario', {
  method: id ? 'PUT' : 'POST',
  body: JSON.stringify(agenda),
});

// Recupera un borrador al volver a abrir su dirección desde el menú.
export const consultarAgenda = (id, signal) => api(`/agendas/${id}`, { signal });
export const consultarLiquidacionGuardada = async (id, signal) =>
  normalizarLiquidacion(await api(`/agendas/${id}/liquidacion`, { signal }));
