// La consulta espera a que la persona termine de cambiar un campo para no saturar la API.
import { useEffect, useState } from 'react';
import { consultarLiquidacion } from '../servicios/agendaApi';

// Cada cambio cancela la consulta anterior; una respuesta antigua no reemplaza el valor actual.
export function useLiquidacion(solicitud, habilitada) {
  const [estado, setEstado] = useState({ datos: null, cargando: false, error: '' });
  const texto = JSON.stringify(solicitud);
  useEffect(() => {
    if (!habilitada) { setEstado({ datos: null, cargando: false, error: '' }); return; }
    const controlador = new AbortController();
    let vigente = true;
    setEstado({ datos: null, cargando: true, error: '' });
    const espera = setTimeout(async () => {
      try {
        const datos = await consultarLiquidacion(JSON.parse(texto), controlador.signal);
        if (vigente) setEstado({ datos, cargando: false, error: '' });
      } catch (error) {
        if (vigente && error.name !== 'AbortError') setEstado({ datos: null, cargando: false, error: error.message });
      }
    }, 400);
    return () => { vigente = false; clearTimeout(espera); controlador.abort(); };
  }, [texto, habilitada]);
  return estado;
}
