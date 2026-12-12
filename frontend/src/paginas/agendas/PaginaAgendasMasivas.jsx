import { useState } from 'react';
import { obtenerEquipo, crearMasivas } from '../../servicios/modulosApi';
import { useConsulta } from '../../ganchos/useConsulta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import Alerta from '../../componentes/ui/Alerta';

const inicial = { destinoId: '', fechaInicio: '', fechaFin: '', entidadDestino: '', contactoDestino: '', objetivo: '' };
export default function PaginaAgendasMasivas() {
  const consulta = useConsulta(obtenerEquipo);
  const [form, setForm] = useState(inicial);
  const [documentos, setDocumentos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const equipo = consulta.datos?.instructores || [];
  const visibles = equipo.filter(p => [p.nombre, p.documento].join(' ').toLocaleLowerCase('es').includes(busqueda.trim().toLocaleLowerCase('es')));
  function campo(nombre, etiqueta, props = {}) {
    return <CampoAgenda nombre={nombre} etiqueta={etiqueta} valor={form[nombre]} required alCambiar={valor => setForm(f => ({ ...f, [nombre]: valor }))} {...props}/>;
  }
  async function crear(evento) {
    evento.preventDefault();
    if (!documentos.length || enviando) return;
    setEnviando(true); setAviso(null);
    try {
      const resultado = await crearMasivas({ ...form, documentos });
      setAviso({ tipo: 'exito', mensaje: `Se crearon ${resultado.ids.length} agendas individuales. Cada integrante puede completar su borrador.` });
      setDocumentos([]); setForm(inicial);
    } catch (e) { setAviso({ tipo: 'error', mensaje: e.message }); }
    finally { setEnviando(false); }
  }
  return <article className="agenda-funcionario">
    <header className="cabecera-agenda"><h1>Agendas del equipo</h1><p>Selecciona integrantes asignados para crear sus borradores con un mismo destino, periodo y objetivo.</p></header>
    <EstadoConsulta {...consulta}/><Alerta {...aviso} alCerrar={() => setAviso(null)}/>
    {consulta.datos && <form onSubmit={crear}>
      <fieldset className="seccion-agenda" disabled={enviando}><legend>Integrantes asignados</legend>
        <CampoAgenda nombre="buscarEquipo" etiqueta="Buscar por nombre o documento" type="search" valor={busqueda} alCambiar={setBusqueda}/>
        {visibles.map(p => <label key={p.documento} className="opcion-obligacion"><input type="checkbox" checked={documentos.includes(p.documento)}
          onChange={e => setDocumentos(actual => e.target.checked ? [...actual, p.documento] : actual.filter(doc => doc !== p.documento))}/>
          <span>{p.nombre} · {p.documento}</span></label>)}
        {!visibles.length && <p>{equipo.length ? 'No hay coincidencias.' : 'No tienes integrantes asignados con vínculo vigente.'}</p>}
      </fieldset>
      {!!equipo.length && <><fieldset className="seccion-agenda" disabled={enviando}><legend>Datos compartidos</legend><div className="rejilla-agenda">
        {campo('destinoId', 'Municipio de destino', { opciones: consulta.datos.municipios.map(m => ({ valor: String(m.id_municipio), texto: m.nombre })) })}
        {campo('entidadDestino','Entidad de destino',{ maxLength: 180 })}{campo('contactoDestino','Persona de contacto',{ maxLength: 150 })}
        {campo('fechaInicio','Fecha de inicio',{ type:'date' })}{campo('fechaFin','Fecha de finalización',{ type:'date', min:form.fechaInicio })}
      </div>{campo('objetivo','Objetivo del desplazamiento',{ filas:3, maxLength:2000 })}</fieldset>
      <button className="btn" disabled={!documentos.length || enviando}>{enviando ? 'Creando agendas…' : `Crear borradores (${documentos.length})`}</button></>}
    </form>}
  </article>;
}