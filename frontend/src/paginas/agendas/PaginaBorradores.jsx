import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { listarMisAgendas, enviarAgenda } from '../../servicios/perfilApi';
import { useConsulta } from '../../ganchos/useConsulta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import Alerta from '../../componentes/ui/Alerta';

export default function PaginaBorradores() {
  const { usuario } = useAutenticacion();
  const consulta = useConsulta(listarMisAgendas);
  const borradores = consulta.datos?.agendas;
  const [error, setError] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [enviando, setEnviando] = useState(null);
  const [aviso, setAviso] = useState('');
  async function enviar(id) {
    setEnviando(id);
    setAviso('');
    setError('');
    try {
      const respuesta = await enviarAgenda(id);
      setAviso(respuesta.mensaje);
      consulta.recargar();
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setEnviando(null);
    }
  }
  const agendasFiltradas = (borradores || []).filter(agenda =>
    !estadoFiltro || agenda.estado === estadoFiltro,
  );
  return (
    <article className="agenda-funcionario">
      <header className="cabecera-agenda">
        <h1>Mis agendas</h1>
        <p>Consulta borradores, revisiones, devoluciones y agendas aprobadas.</p>
      </header>
      <Link
        className="btn"
        to={
          usuario.tipo === 'contratista'
            ? '/agenda-contratista'
            : '/solicitar-comision'
        }
      >
        Crear agenda
      </Link>
      <EstadoConsulta {...consulta}/>
      <Alerta tipo="error" mensaje={error} alCerrar={() => setError('')}/>
      <Alerta tipo="exito" mensaje={aviso} alCerrar={() => setAviso('')}/>
      {borradores && (
        <div className="barra-tabla">
          <div className="campo-agenda">
            <label htmlFor="filtroEstado">Filtrar por estado</label>
            <select id="filtroEstado" value={estadoFiltro} onChange={evento => setEstadoFiltro(evento.target.value)}>
              <option value="">Todos</option>
              {[...new Set(borradores.map(item => item.estado))].map(estado =>
                <option key={estado} value={estado}>{estado}</option>,
              )}
            </select>
          </div>
        </div>
      )}
      {borradores && agendasFiltradas.length === 0 && <p>{estadoFiltro ? 'No hay agendas que coincidan con el filtro.' : 'Todavía no tienes agendas.'}</p>}
      <ul className="lista-borradores">
        {agendasFiltradas.map(agenda => (
          <li className="seccion-agenda" key={agenda.id}>
            <Link to={`/agendas/${agenda.id}/detalle`}>
              {agenda.destino || 'Agenda de desplazamiento'}
            </Link>
            <p>{agenda.destino} · {agenda.fechaInicio} · {agenda.estado}</p>
            {(agenda.estado === 'Borrador' || agenda.estado === 'Devuelta') && (
              <div className="acciones-guardar">
                <Link className="btn" to={`/agendas/${agenda.tipo}/${agenda.id}`}>
                  Continuar agenda
                </Link>
                <button className="btn" type="button" disabled={enviando !== null} onClick={() => enviar(agenda.id)}>
                  {enviando === agenda.id ? 'Enviando…' : 'Firmar y enviar'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}
