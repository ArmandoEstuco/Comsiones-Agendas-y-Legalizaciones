import { useState } from 'react';
import { Link } from 'react-router-dom';
import { obtenerNotificaciones, marcarLeida } from '../../servicios/modulosApi';
import { useConsulta } from '../../ganchos/useConsulta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import Alerta from '../../componentes/ui/Alerta';

export default function PaginaNotificaciones() {
  const consulta = useConsulta(obtenerNotificaciones);
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [ocupado, setOcupado] = useState(null);
  const [error, setError] = useState('');
  async function leer(id) {
    setOcupado(id);
    setError('');
    try {
      await marcarLeida(id);
      window.dispatchEvent(new Event('sical:notificaciones'));
      consulta.recargar();
    } catch (fallo) { setError(fallo.message); }
    finally { setOcupado(null); }
  }
  const elementos = consulta.datos?.notificaciones || [];
  const visibles = elementos.filter(item => !soloPendientes || !item.leida);
  return <article className="agenda-funcionario">
    <header className="cabecera-agenda"><h1>Notificaciones</h1><p>Movimientos y observaciones de tus solicitudes.</p></header>
    <div className="barra-filtros"><button className="btn secundario" type="button" onClick={consulta.recargar} disabled={consulta.cargando}>Actualizar</button>
      <label className="control-check"><input type="checkbox" checked={soloPendientes} onChange={e => setSoloPendientes(e.target.checked)}/>Solo sin leer</label></div>
    <Alerta tipo="error" mensaje={error} alCerrar={() => setError('')}/>
    <EstadoConsulta {...consulta}/>
    {consulta.datos && <ul className="lista-registros">{visibles.map(item => <li key={item.id} className="seccion-agenda">
      <div className="linea-estado"><h2>{item.asunto || 'Movimiento de agenda'}</h2><span className="insignia">{item.leida ? 'Leída' : 'Sin leer'}</span></div>
      <p>{item.mensaje}</p><p className="fecha-evento">{new Date(item.fecha).toLocaleString('es-CO')}</p>
      <div className="acciones-fila">{item.puedeAbrirAgenda && <Link className="btn secundario" to={`/agendas/${item.agendaId}/detalle`}>Ver solicitud</Link>}
        {!item.leida && <button type="button" className="enlace-boton" disabled={ocupado !== null} onClick={() => leer(item.id)}>Marcar como leída</button>}</div>
    </li>)}{!visibles.length && <li className="seccion-agenda">No hay notificaciones{soloPendientes ? ' sin leer' : ''}.</li>}</ul>}
  </article>;
}
