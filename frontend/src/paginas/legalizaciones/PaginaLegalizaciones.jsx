import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useConsulta } from '../../ganchos/useConsulta';
import { obtenerLegalizaciones } from '../../servicios/modulosApi';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import Alerta from '../../componentes/ui/Alerta';
import { api } from '../../servicios/api';

function InformeAcciones({ agenda, recargar }) {
  const [abierto, setAbierto] = useState(false);
  const [informe, setInforme] = useState(agenda.informeAcciones || '');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null);

  async function guardar(evento) {
    evento.preventDefault();
    if (guardando || !informe.trim()) return;
    setGuardando(true);
    setAviso(null);
    try {
      const resultado = await api(`/legalizaciones/${agenda.id}/informe`, {
        method: 'PUT', body: JSON.stringify({ informe }),
      });
      setAviso({ tipo: 'exito', mensaje: resultado.mensaje });
      recargar();
    } catch (error) {
      setAviso({ tipo: 'error', mensaje: error.message });
    } finally {
      setGuardando(false);
    }
  }

  if (!agenda.informeEditable) return agenda.informeAcciones && <>
    <h3>Informe de acciones desarrolladas</h3><p className="texto-multilinea">{agenda.informeAcciones}</p>
  </>;
  return <div className="jornada-resumen">
    <button className="btn secundario" type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
      {abierto ? 'Ocultar informe' : agenda.informeAcciones ? 'Editar borrador del informe' : 'Preparar informe'}
    </button>
    {abierto && <form className="formulario-informe" onSubmit={guardar} aria-busy={guardando}>
      <CampoAgenda nombre={`informe-${agenda.id}`} etiqueta="Acciones desarrolladas" valor={informe}
        ayuda="El borrador queda guardado en SICAL para continuar su preparación."
        alCambiar={setInforme} filas={5} maxLength={8000} required disabled={guardando}/>
      <Alerta {...aviso} alCerrar={() => setAviso(null)}/>
      <button className="btn" disabled={guardando || !informe.trim()}>{guardando ? 'Guardando…' : 'Guardar borrador'}</button>
    </form>}
  </div>;
}

export default function PaginaLegalizaciones() {
  const consulta = useConsulta(obtenerLegalizaciones);
  const agendas = consulta.datos?.agendas || [];
  return <article className="agenda-funcionario"><header className="cabecera-agenda"><h1>Mis legalizaciones</h1>
    <p>Consulta las comisiones aprobadas y sus expedientes.</p></header>
    <EstadoConsulta {...consulta}/>{consulta.datos && <ul className="lista-registros">{agendas.map(a => <li key={a.id} className="seccion-agenda">
      <div className="linea-estado"><h2>{a.destino || `Agenda ${a.id}`}</h2><span className="insignia">{a.estadoLegalizacion || 'Sin expediente'}</span></div>
      <p>{a.fechaInicio} — {a.fechaFin}</p>{a.observaciones && <p>{a.observaciones}</p>}
      <Link className="enlace-boton" to={`/agendas/${a.id}/detalle`}>Consultar agenda aprobada</Link>
      <InformeAcciones agenda={a} recargar={consulta.recargar}/>
    </li>)}{!agendas.length && <li className="seccion-agenda">Aún no tienes agendas aprobadas para legalizar.</li>}</ul>}
  </article>;
}
