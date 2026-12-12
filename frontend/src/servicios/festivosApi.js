import { api } from './api';

export async function consultarDiasFestivos(anio, signal) {
  const respuesta=await api(`/dias-festivos?anio=${encodeURIComponent(anio)}`, { signal });
  return respuesta.dias_festivos;
}
