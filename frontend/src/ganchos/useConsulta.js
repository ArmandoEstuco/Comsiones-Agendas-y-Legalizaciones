import { useEffect, useReducer, useState } from 'react';

export function useConsulta(consultar) {
  const [intento, recargar] = useReducer(valor => valor + 1, 0);
  const [estado, setEstado] = useState({ datos: null, cargando: true, error: '' });
  useEffect(() => {
    const controlador = new AbortController();
    setEstado({ datos: null, cargando: true, error: '' });
    consultar(controlador.signal)
      .then(datos => {
        if (!controlador.signal.aborted) setEstado({ datos, cargando: false, error: '' });
      })
      .catch(error => {
        if (!controlador.signal.aborted) setEstado({ datos: null, cargando: false, error: error.message });
      });
    return () => controlador.abort();
  }, [consultar, intento]);
  return { ...estado, recargar };
}