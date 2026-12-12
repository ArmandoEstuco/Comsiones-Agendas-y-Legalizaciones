import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { consultarAgenda, consultarLiquidacionGuardada } from '../../servicios/agendaApi';
import { obtenerPdf, obtenerHistorial } from '../../servicios/modulosApi';
import { revisarAgenda, enviarAgenda } from '../../servicios/perfilApi';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { useConsulta } from '../../ganchos/useConsulta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import Alerta from '../../componentes/ui/Alerta';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import DocumentoPdf from '../../componentes/agendas/DocumentoPdf';
import ResumenLiquidacion from '../../componentes/agendas/ResumenLiquidacion';

export default function PaginaDetalle() {
  const { id } = useParams();
  const { usuario } = useAutenticacion();
  const cargar = useCallback(signal => consultarAgenda(id, signal), [id]);
  const cargarHistorial = useCallback(signal => obtenerHistorial(id, signal), [id]);
  const pdf = useCallback(signal => obtenerPdf(id, signal), [id]);
  const cargarLiquidacion = useCallback(signal => consultarLiquidacionGuardada(id, signal), [id]);
  const consulta = useConsulta(cargar);
  const historial = useConsulta(cargarHistorial);
  const liquidacion = useConsulta(cargarLiquidacion);
  const [observacion, setObservacion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const a = consulta.datos?.agenda;
  const editar = a?.esPropia && ['Borrador','Devuelta'].includes(a.estado);
  const debeCorregirse = a?.estado === 'Devuelta a coordinación';
  const etiquetaAprobar = usuario.rol === 'viaticos'
    ? (a?.tipo === 'contratista' ? 'Verificar y remitir' : 'Verificar diligenciamiento')
    : (a?.estado === 'En revisión de coordinación' ? 'Dar visto bueno' : 'Firmar y aprobar');
  async function ejecutar(accion) {
    if (ocupado) return;
    if (accion === 'devolver' && !observacion.trim()) {
      setAviso({ tipo:'error', mensaje:'Indica qué debe corregirse antes de devolver la agenda.' }); return;
    }
    setOcupado(true); setAviso(null);
    try {
      const resultado = accion === 'enviar' ? await enviarAgenda(id) : await revisarAgenda(id, { accion, observacion:observacion.trim() });
      setAviso({ tipo:'exito', mensaje:resultado.mensaje }); setObservacion('');
      consulta.recargar(); historial.recargar(); liquidacion.recargar(); window.dispatchEvent(new Event('sical:notificaciones'));
    } catch (e) { setAviso({ tipo:'error', mensaje:e.message }); }
    finally { setOcupado(false); }
  }
  return <article className="agenda-funcionario">
    <header className="cabecera-agenda"><h1>Detalle de la agenda {id}</h1>{a && <p>{a.comisionado} {a.destino && '· '+a.destino}</p>}</header>
    <Alerta {...aviso} alCerrar={() => setAviso(null)}/><EstadoConsulta {...consulta}/>
    {a && <><section className="seccion-agenda"><div className="linea-estado"><h2>Solicitud de desplazamiento</h2><span className="insignia">{a.estado}</span></div>
      <dl className="ficha-agenda">{Object.entries({
        'Tipo de comisionado':a.tipo, 'Fecha de elaboración':a.fechaElaboracion, 'Inicio':a.fechaInicio, 'Finalización':a.fechaFin,
        'Destino':a.destino, 'Entidad':a.entidadDestino,'Contacto':a.contactoDestino,'Dependencia':a.dependencia,
        'Objetivo':a.objetivo, 'Salida después del mediodía':a.justificacionSalidaTarde, 'Justificación de persona única':a.justificacionPersonaUnica,
        'Observaciones':a.observaciones,
      }).filter(([,v]) => !!v).map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {!!a.obligacionesDetalle?.length && <><h3>Obligaciones contractuales</h3><ul className="lista-texto">{a.obligacionesDetalle.map(ob => <li key={ob.id}>{ob.descripcion}</li>)}</ul></>}
      {editar && <Link className="btn secundario" to={`/agendas/${a.tipo}/${id}`}>{a.estado === 'Devuelta' ? 'Corregir agenda' : 'Editar borrador'}</Link>}
    </section>
    <section className="seccion-agenda"><h2>Detalle diario</h2>{(a.dias || []).map(dia => <div className="jornada-resumen" key={dia.fecha}>
      <h3>{dia.fecha}</h3><ul className="lista-texto">{dia.actividades.map((act,i) => <li key={i}><strong>{act.horaInicio?.slice(0,5)} – {act.horaFin?.slice(0,5)}</strong> · {act.descripcion}{act.desplazamientoInterno && <p className="fecha-evento">Desplazamiento interno</p>}</li>)}</ul>
    </div>)}{!a.dias?.length && <p>La agenda aún no tiene jornadas registradas.</p>}</section>
    <ResumenLiquidacion {...liquidacion}/>
    <DocumentoPdf key={`${id}-${a.estado}-${a.firmas?.length || 0}`} obtener={pdf} nombre={`Agenda_${id}.pdf`}/>
    <section className="seccion-agenda"><h2>Firmas registradas</h2>{a.firmas?.length ? <ul className="lista-texto">{a.firmas.map((f,i) => <li key={i}>{f.nombre} · {f.tipo} · {new Date(f.fecha).toLocaleString('es-CO')} · Versión {f.version}</li>)}</ul> : <p>Aún no se ha firmado esta versión.</p>}</section>
    <section className="seccion-agenda"><h2>Historial y observaciones</h2><EstadoConsulta {...historial}/>
      {historial.datos && (historial.datos.historial.length ? <ol className="linea-tiempo">{historial.datos.historial.map((h,i) => <li key={i}>
        <strong>{h.anterior && h.anterior+' → '}{h.estado}</strong><p>{h.actor} · {new Date(h.fecha).toLocaleString('es-CO')}</p>{h.comentario && <blockquote>{h.comentario}</blockquote>}
      </li>)}</ol> : <p>Aún no hay movimientos registrados.</p>)}</section>
    {a.puedeRevisar && <section className="seccion-agenda"><h2>Decisión de revisión</h2>
      <CampoAgenda nombre="observacionDecision" etiqueta="Observaciones" ayuda="Obligatorias para devolver la agenda." filas={3} maxLength={2000} valor={observacion} alCambiar={setObservacion}/>
      <div className="acciones-fila">{!debeCorregirse && <button className="btn" disabled={ocupado} onClick={() => ejecutar('aprobar')}>{etiquetaAprobar}</button>}
        <button className="btn secundario" disabled={ocupado} onClick={() => ejecutar('devolver')}>Devolver con observaciones</button></div>
    </section>}
    {editar && <div className="acciones-guardar"><button type="button" className="btn" onClick={() => ejecutar('enviar')} disabled={ocupado}>{a.estado === 'Devuelta' ? 'Firmar y reenviar' : 'Firmar y enviar'}</button></div>}
    </>}
  </article>;
}
