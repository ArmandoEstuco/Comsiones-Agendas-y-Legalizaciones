import { useState } from 'react';
import { api } from '../../servicios/api';
import { useConsulta } from '../../ganchos/useConsulta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import Alerta from '../../componentes/ui/Alerta';

const consultar = signal => api('/agendas/excepciones', { signal });
const estados = { pendiente: 'Pendiente', aprobada: 'Aprobada', devuelta: 'Devuelta' };

export default function AutorizacionesExcepcionales({ esSubdirector }) {
  const consulta = useConsulta(consultar);
  const [ocupada, setOcupada] = useState(false);
  const [aviso, setAviso] = useState(null);
  async function guardar(evento, solicitud) {
    evento.preventDefault();
    if (ocupada) return;
    const datos = new FormData(evento.currentTarget, evento.nativeEvent.submitter);
    const url = esSubdirector ? `/agendas/excepciones/${solicitud.id_excepcion}/decision` :
      `/agendas/${solicitud.agenda}/excepciones`;
    setOcupada(true);
    setAviso(null);
    try {
      const resultado = await api(url, { method: 'POST', body: esSubdirector ? datos : JSON.stringify(Object.fromEntries(datos)) });
      setAviso({ tipo: 'exito', mensaje: resultado.mensaje });
      consulta.recargar();
    } catch (error) {
      setAviso({ tipo: 'error', mensaje: error.message });
    } finally {
      setOcupada(false);
    }
  }
  return <section className="seccion-agenda">
    <h2>Autorizaciones excepcionales</h2>
    <EstadoConsulta {...consulta}/>
    <Alerta {...aviso} alCerrar={() => setAviso(null)}/>
    {consulta.datos?.solicitudes.length === 0 && <p>No hay solicitudes para mostrar.</p>}
    {consulta.datos?.solicitudes.map(s => <article className="jornada-resumen" key={s.agenda}>
      <h3>{s.comisionado} · {s.destino}</h3>
      <p>Agenda {s.agenda} · {s.inicio} a {s.fin} · {estados[s.estado] || 'Sin solicitar'}</p>
      {s.justificacion && <p>{s.justificacion}</p>}
      {s.observacion && <p>{s.observacion}</p>}
      {(esSubdirector || !s.estado || s.estado === 'devuelta') && <form onSubmit={e => guardar(e,s)}>
        <fieldset className="opciones-agenda" disabled={ocupada}>
          <div className="campo-agenda">
            <label htmlFor={`razon-${s.agenda}`}>{esSubdirector ? 'Observación de la decisión' : 'Justificación de la solicitud'}</label>
            <textarea id={`razon-${s.agenda}`} name={esSubdirector ? 'observacion' : 'justificacion'} rows={3} maxLength={2000} required={!esSubdirector}/>
          </div>
          {esSubdirector && <>
            <div className="campo-agenda">
              <label htmlFor={`soporte-${s.agenda}`}>Soporte PDF para aprobar</label>
              <input className="selector-firma" id={`soporte-${s.agenda}`} name="soporte" type="file" accept="application/pdf,.pdf"/>
            </div>
            <div className="acciones-fila"><button className="btn" name="accion" value="aprobar">Autorizar desplazamiento</button>
              <button className="btn secundario" name="accion" value="devolver">Devolver solicitud</button></div>
          </>}
          {!esSubdirector && <button className="btn">Solicitar autorización</button>}
        </fieldset>
      </form>}
    </article>)}
  </section>;
}

