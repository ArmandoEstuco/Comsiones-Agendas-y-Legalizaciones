import { useEffect,useRef } from 'react';
export default function Confirmacion({registro,ocupado,alCancelar,alConfirmar,error}) {
  const dialog=useRef(null);
  useEffect(()=>{if(registro) dialog.current?.showModal();else dialog.current?.close();},[registro]);
  return <dialog ref={dialog} className="dialogo" aria-labelledby="titulo-confirmacion" onCancel={e=>{e.preventDefault();if(!ocupado) alCancelar();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();if(!ocupado) alCancelar();}}}>
    <h2 id="titulo-confirmacion">¿Eliminar este registro?</h2><p>Vas a eliminar <strong>{registro?.nombre || registro?.concepto || `${registro?.nombres||''} ${registro?.apellidos||''}`}</strong>. Esta acción no se puede deshacer.</p>
    {error && <p role="alert" className="mensaje-error">{error}</p>}
    <div className="acciones"><button autoFocus type="button" className="btn secundario" onClick={alCancelar} disabled={ocupado}>Cancelar</button><button type="button" className="btn peligro" onClick={alConfirmar} disabled={ocupado}>{ocupado?'Eliminando…':'Eliminar'}</button></div>
  </dialog>;
}
