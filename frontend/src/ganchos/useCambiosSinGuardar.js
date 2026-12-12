// Se protegen tres salidas distintas: enlaces internos, recarga y cierre de sesión.
import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';

export function useCambiosSinGuardar(hayCambios) {
  const salidaConfirmada = useRef(false);
  // El router de datos permite detener la navegación antes de desmontar el formulario.
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => hayCambios && !salidaConfirmada.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search));
  useEffect(() => { salidaConfirmada.current = false; }, [hayCambios]);
  useEffect(() => {
    function antesDeCerrar(evento) { if (hayCambios) { evento.preventDefault(); evento.returnValue = ''; } }
    function antesDeSalir(evento) {
      if (hayCambios && !window.confirm('Tienes cambios sin guardar. ¿Quieres cerrar sesión y descartarlos?')) evento.preventDefault();
      else salidaConfirmada.current = true;
    }
    function cancelarSalida() { salidaConfirmada.current = false; }
    window.addEventListener('beforeunload', antesDeCerrar);
    window.addEventListener('sical:antes-cerrar-sesion', antesDeSalir);
    window.addEventListener('sical:cancelar-salida', cancelarSalida);
    return () => { window.removeEventListener('beforeunload', antesDeCerrar); window.removeEventListener('sical:antes-cerrar-sesion', antesDeSalir); window.removeEventListener('sical:cancelar-salida', cancelarSalida); };
  }, [hayCambios]);
  return bloqueo;
}
