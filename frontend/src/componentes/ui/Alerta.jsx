import { useEffect } from 'react';
export default function Alerta({mensaje,tipo='exito',alCerrar}) {
  useEffect(()=>{if(!mensaje || !alCerrar || tipo==='error') return;const timer=setTimeout(alCerrar,5000);return ()=>clearTimeout(timer);},[mensaje,tipo,alCerrar]);
  if(!mensaje) return null;
  return <div className={`alerta ${tipo}`} role={tipo==='error'?'alert':'status'}><span>{mensaje}</span>{alCerrar && <button type="button" aria-label="Cerrar mensaje" onClick={alCerrar}>×</button>}</div>;
}
