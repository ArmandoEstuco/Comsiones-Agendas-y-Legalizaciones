import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../servicios/api';
import { devolverMasivas } from '../../servicios/modulosApi';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { useConsulta } from '../../ganchos/useConsulta';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import Alerta from '../../componentes/ui/Alerta';
import AutorizacionesExcepcionales from './AutorizacionesExcepcionales';

const filtrosIniciales = { estado:'', fecha:'', comisionado:'', destino:'' };
export default function PaginaRevision() {
  const { usuario } = useAutenticacion();
  const [historico, setHistorico] = useState(false);
  const [excepciones, setExcepciones] = useState(false);
  const cargar = useCallback(signal => api('/agendas/revision'+(historico ? '?historial=1' : ''), { signal }), [historico]);
  const consulta = useConsulta(cargar);
  const [filtros, setFiltros] = useState(filtrosIniciales);
  const [seleccion, setSeleccion] = useState([]);
  const [observacion, setObservacion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const masiva = !historico && ['supervisor','viaticos'].includes(usuario.rol);
  const tramitaExcepciones = usuario.esCoordinador || usuario.rol === 'subdirector';
  const filas = consulta.datos?.agendas || [];
  const visibles = filas.filter(a => (!filtros.estado || a.estado === filtros.estado) &&
    (!filtros.fecha || (a.fechaInicio <= filtros.fecha && a.fechaFin >= filtros.fecha)) &&
    ['comisionado','destino'].every(k => (a[k] || '').toLocaleLowerCase('es').includes(filtros[k].trim().toLocaleLowerCase('es'))));
  const elegirFiltro = (k,v) => { setFiltros(actual => ({ ...actual,[k]:v })); setSeleccion([]); };
  async function devolver(e) {
    e.preventDefault();
    if (!observacion.trim() || !seleccion.length || ocupado) return;
    setOcupado(true); setAviso(null);
    try { await devolverMasivas(seleccion, observacion.trim());
      setAviso({ tipo:'exito', mensaje:`Se devolvieron ${seleccion.length} agendas.` });
      setSeleccion([]); setObservacion(''); consulta.recargar();
    } catch (fallo) { setAviso({ tipo:'error', mensaje:fallo.message }); }
    finally { setOcupado(false); }
  }
  return <article className="agenda-funcionario"><header className="cabecera-agenda"><h1>Bandeja de revisión</h1>
    <p>Consulta cada expediente antes de registrar tu decisión.</p></header>
    {tramitaExcepciones && <button className="btn secundario" type="button" aria-expanded={excepciones}
      onClick={() => setExcepciones(valor => !valor)}>{excepciones ? 'Volver a la bandeja' : 'Autorizaciones excepcionales'}</button>}
    {excepciones ? <AutorizacionesExcepcionales esSubdirector={usuario.rol === 'subdirector'}/> : <>
    <div className="selector-vista" aria-label="Contenido de la bandeja">{[[false,'Pendientes'],[true,'Historial de revisión']].map(([valor,nombre]) =>
      <button type="button" key={nombre} aria-pressed={historico === valor} disabled={ocupado} onClick={() => { setHistorico(valor); setSeleccion([]); setFiltros(filtrosIniciales); }}>{nombre}</button>)}</div>
    <Alerta {...aviso} alCerrar={() => setAviso(null)}/><EstadoConsulta {...consulta}/>
    {consulta.datos && <><fieldset className="seccion-agenda" disabled={ocupado}><legend>Filtrar agendas</legend><div className="rejilla-agenda filtros-revision">
      {Object.entries({ comisionado:'Comisionado', destino:'Municipio', fecha:'Fecha del desplazamiento', estado:'Estado' }).map(([k,label]) =>
        <CampoAgenda key={k} nombre={'filtro-'+k} etiqueta={label} valor={filtros[k]} alCambiar={v => elegirFiltro(k,v)} type={k === 'fecha' ? 'date':'search'}
          opciones={k === 'estado' ? [...new Set(filas.map(a => a.estado))].map(estado => ({ valor:estado,texto:estado })) : undefined}/>)}
    </div></fieldset><div className="tabla-responsive" tabIndex={0} role="region" aria-label="Resultados de revisión"><table><thead><tr>
      {masiva && <th>Seleccionar</th>}<th>Comisionado</th><th>Municipio</th><th>Fechas</th><th>Estado</th><th>Expediente</th>
    </tr></thead><tbody>{visibles.map(a => <tr key={a.id}>{masiva && <td><input type="checkbox" disabled={ocupado} checked={seleccion.includes(a.id)}
      aria-label={`Seleccionar agenda ${a.id}`} onChange={e => setSeleccion(actual => e.target.checked ? [...actual,a.id] : actual.filter(id => id !== a.id))}/></td>}
      <td>{a.comisionado}</td><td>{a.destino}</td><td>{a.fechaInicio} — {a.fechaFin}</td><td>{a.estado}</td>
      <td><Link className="enlace-boton" to={`/agendas/${a.id}/detalle`}>Ver agenda {a.id}</Link></td></tr>)}
      {!visibles.length && <tr><td colSpan={masiva ? 6 : 5}>{filas.length ? 'No hay coincidencias con estos filtros.' : historico ? 'Aún no has revisado agendas.' : 'No hay agendas pendientes de tu revisión.'}</td></tr>}
    </tbody></table></div>
    {masiva && seleccion.length > 0 && <form className="seccion-agenda" onSubmit={devolver}><h2>Devolución masiva</h2>
      <CampoAgenda nombre="observacionMasiva" etiqueta="Motivo de devolución" filas={3} valor={observacion} required maxLength={2000} alCambiar={setObservacion}/>
      <button className="btn" disabled={ocupado || !observacion.trim()}>Devolver {seleccion.length} agenda(s)</button></form>}</>}
  </>}
  </article>;
}
