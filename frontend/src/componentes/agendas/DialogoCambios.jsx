// La confirmación permite volver al formulario o continuar hacia el destino solicitado.
import { useEffect, useRef } from 'react';

export default function DialogoCambios({ bloqueo }) {
  const dialogo = useRef(null);
  useEffect(() => { if (bloqueo.state === 'blocked') dialogo.current?.showModal(); else dialogo.current?.close(); }, [bloqueo.state]);
  return <dialog ref={dialogo} className="dialogo" aria-labelledby="titulo-cambios" onCancel={evento => { evento.preventDefault(); bloqueo.reset?.(); }} onKeyDown={evento => { if (evento.key === 'Escape') { evento.preventDefault(); bloqueo.reset?.(); } }}>
    <h2 id="titulo-cambios">Tienes cambios sin guardar</h2><p>Si sales ahora, se perderán los cambios realizados desde el último guardado.</p>
    <div className="acciones"><button autoFocus type="button" className="btn" onClick={() => bloqueo.reset?.()}>Seguir editando</button><button type="button" className="btn secundario" onClick={() => bloqueo.proceed?.()}>Salir sin guardar</button></div>
  </dialog>;
}
