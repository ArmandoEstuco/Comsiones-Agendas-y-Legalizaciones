import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  cargarConfiguracionAgenda,
  consultarAgenda,
} from '../../servicios/agendaApi';
import { guardarContratista, leerPerfil } from '../../servicios/perfilApi';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import Alerta from '../../componentes/ui/Alerta';
import DialogoCambios from '../../componentes/agendas/DialogoCambios';
import { useCambiosSinGuardar } from '../../ganchos/useCambiosSinGuardar';
import { copiarActividades, fechasDelRango, sincronizarDias } from '../../agendas/modeloAgenda';
import TarjetaDia from '../../componentes/agendas/TarjetaDia';
import CamposGastos from '../../componentes/agendas/CamposGastos';
import ResumenLiquidacion from '../../componentes/agendas/ResumenLiquidacion';
import { useLiquidacion } from '../../ganchos/useLiquidacion';

const inicial = {
  destinoId: '',
  entidadDestino: '',
  contactoDestino: '',
  fechaInicio: '',
  fechaFin: '',
  objetivo: '',
  obligaciones: [],
  dias: [],
  gastos: {},
};

export default function PaginaAgendaContratista() {
  const { id } = useParams();
  const [agenda, setAgenda] = useState(inicial);
  const [base, setBase] = useState(JSON.stringify(inicial));
  const [contexto, setContexto] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [aviso, setAviso] = useState(null);
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [idGuardado, setIdGuardado] = useState(id);
  const [intentoCarga, setIntentoCarga] = useState(0);
  const soloLectura = Boolean(agenda.estado && !['Borrador', 'Devuelta'].includes(agenda.estado));
  const bloqueo = useCambiosSinGuardar(JSON.stringify(agenda) !== base);
  const liquidacion = useLiquidacion({ ...agenda, tipoAgenda: 'contratista' },
    !!contexto && !!agenda.destinoId && fechasDelRango(agenda.fechaInicio, agenda.fechaFin).length > 0);

  useEffect(() => {
    setContexto(null);
    setAviso(null);
    const controlador = new AbortController();
    const { signal } = controlador;
    Promise.all([
      leerPerfil(signal),
      cargarConfiguracionAgenda(signal),
      id ? consultarAgenda(id, signal) : null,
    ])
      .then(([perfil, config, borrador]) => {
        if (signal.aborted) return;
        const palmira = config.municipios.find(item => item.nombre.toLocaleLowerCase('es') === 'palmira');
        const datos = { ...inicial, origenId: palmira ? String(palmira.id_municipio) : '', ...borrador?.agenda };
        datos.dias = sincronizarDias(datos).map(dia => ({
          ...dia,
          ida: dia.ida || { origenId: datos.origenId, destinoId: datos.destinoId, medio: 'terrestre' },
          regreso: dia.regreso || { origenId: datos.destinoId, destinoId: datos.origenId, medio: 'terrestre' },
          actividades: copiarActividades(dia.actividades),
        }));
        setIdGuardado(id);
        setContexto({ perfil, config });
        setAgenda(datos);
        setBase(JSON.stringify(datos));
      })
      .catch(error => {
        if (!signal.aborted) setAviso({ tipo: 'error', mensaje: error.message });
      });
    return () => {
      controlador.abort();
    };
  }, [id, intentoCarga]);

  function cambiar(nombre, valor) {
    setAgenda(actual => {
      const siguiente = { ...actual, [nombre]: valor };
      if (nombre === 'fechaInicio' || nombre === 'fechaFin')
        siguiente.dias = fechasDelRango(siguiente.fechaInicio, siguiente.fechaFin).length ? sincronizarDias(siguiente) : [];
      if (nombre === 'destinoId') siguiente.dias = actual.dias.map(dia => ({
        ...dia,
        ida: { ...dia.ida, destinoId: dia.ida.destinoId === actual.destinoId ? valor : dia.ida.destinoId },
        regreso: { ...dia.regreso, origenId: dia.regreso.origenId === actual.destinoId ? valor : dia.regreso.origenId },
      }));
      return siguiente;
    });
    setErrores(actual => ({ ...actual, [nombre]: '' }));
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (soloLectura || guardando) return;
    const fallos = {
      ...(!contexto.perfil.contrato?.numero && {
        numero: 'Completa primero los datos del contrato en tu perfil.',
      }),
    };
    for (const nombre of [
      'destinoId',
      'entidadDestino',
      'contactoDestino',
      'fechaInicio',
      'fechaFin',
      'objetivo',
    ]) {
      if (!String(agenda[nombre] ?? '').trim())
        fallos[nombre] = 'Completa este campo.';
    }
    if (
      agenda.fechaInicio &&
      agenda.fechaFin &&
      agenda.fechaInicio > agenda.fechaFin
    )
      fallos.fechaFin =
        'La fecha final debe ser igual o posterior a la inicial.';
    if (agenda.fechaInicio && agenda.fechaFin && !fechasDelRango(agenda.fechaInicio, agenda.fechaFin).length)
      fallos.fechaFin = 'Revisa el rango de fechas. La agenda admite hasta 366 días.';
    for (const dia of agenda.dias) {
      for (const tramo of ['ida', 'regreso']) {
        if (!dia[tramo].origenId || !dia[tramo].destinoId)
          fallos[`${dia.fecha}.${tramo}`] = 'Selecciona el origen y el destino.';
      }
      for (const actividad of dia.actividades) {
        if (!actividad.descripcion.trim() || !actividad.horaInicio || !actividad.horaFin || actividad.horaFin <= actividad.horaInicio)
          fallos[actividad.idLocal] = 'Escribe la actividad y un horario válido.';
      }
    }
    const primerVerbo = String(agenda.objetivo || '').trim().split(/\s+/)[0].toLowerCase();
    if (primerVerbo && !/(ar|er|ir)$/u.test(primerVerbo.replace(/[,.;:]$/, '')))
      fallos.objetivo = 'El objetivo debe comenzar con un verbo en infinitivo.';
    if (agenda.obligaciones.length < 1 || agenda.obligaciones.length > 3)
      fallos.obligaciones = 'Selecciona entre una y tres obligaciones.';
    setErrores(fallos);
    if (Object.keys(fallos).length) {
      setAviso({
        tipo: 'error',
        mensaje: 'Revisa los campos marcados para guardar el borrador.',
      });
      return;
    }
    setGuardando(true);
    try {
      const respuesta = await guardarContratista(agenda, idGuardado);
      setIdGuardado(respuesta.id);
      setBase(JSON.stringify(agenda));
      setAviso({ tipo: 'exito', mensaje: respuesta.mensaje });
    } catch (error) {
      setAviso({ tipo: 'error', mensaje: error.message });
    } finally {
      setGuardando(false);
    }
  }

  function campo(nombre, etiqueta, ayuda, props = {}) {
    return (
      <CampoAgenda
        nombre={nombre}
        etiqueta={etiqueta}
        ayuda={ayuda}
        valor={agenda[nombre]}
        error={errores[nombre]}
        alCambiar={valor => cambiar(nombre, valor)}
        {...props}
      />
    );
  }

  // Se conserva en la lista el municipio seleccionado aunque la búsqueda cambie.
  const municipios =
    contexto?.config.municipios.filter(
      item =>
        String(item.id_municipio) === agenda.destinoId ||
        item.nombre
          .toLocaleLowerCase('es')
          .includes(busqueda.trim().toLocaleLowerCase('es')),
    ) ?? [];

  return (
    <article className="agenda-funcionario">
      <header className="cabecera-agenda">
        <h1>Agenda del contratista</h1>
        <p>
          Registra el destino y elige las obligaciones relacionadas con la
          comisión.
        </p>
      </header>
      <Alerta {...aviso} alCerrar={contexto ? () => setAviso(null) : undefined} />
      {!contexto && aviso && <button type="button" className="btn secundario" onClick={() => setIntentoCarga(valor => valor + 1)}>Reintentar</button>}
      {!contexto && !aviso && <p role="status">Cargando datos del contrato…</p>}
      {contexto && (
        <form onSubmit={guardar} noValidate>
          <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
            <legend>Datos del contrato</legend>
            <div className="rejilla-agenda">
              {Object.entries({
                numero: 'Número',
                anio: 'Año',
                vencimiento: 'Vencimiento',
                objeto: 'Objeto',
              }).map(([nombre, etiqueta]) => (
                <CampoAgenda
                  key={nombre}
                  nombre={nombre}
                  etiqueta={etiqueta}
                  valor={contexto.perfil.contrato?.[nombre] || ''}
                  error={errores[nombre]}
                  readOnly
                />
              ))}
              <CampoAgenda
                nombre="clasificacion"
                etiqueta="Clasificación"
                valor="Pública"
                readOnly
              />
              <CampoAgenda
                nombre="ordenador"
                etiqueta="Ordenador del gasto"
                valor={
                  contexto.config.ordenador?.nombre || 'Sin ordenador vigente'
                }
                readOnly
              />
            </div>
            <Link to="/mi-perfil">
              Actualizar datos del contrato en el perfil
            </Link>
          </fieldset>
          <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
            <legend>Destino y fechas</legend>
            <div className="rejilla-agenda">
              <CampoAgenda
                nombre="buscarMunicipio"
                etiqueta="Buscar municipio"
                ayuda="Escribe parte del nombre, por ejemplo Cand."
                valor={busqueda}
                alCambiar={setBusqueda}
              />
              {campo(
                'destinoId',
                'Municipio',
                'Elige el municipio de la comisión.',
                {
                  opciones: municipios.map(item => ({
                    valor: String(item.id_municipio),
                    texto: item.nombre,
                  })),
                },
              )}
              {campo(
                'entidadDestino',
                'Entidad de destino',
                'Escribe el nombre de la institución que visitarás.',
                { maxLength: 180 },
              )}
              {campo(
                'contactoDestino',
                'Persona de contacto',
                'Indica quién te recibirá en el destino.',
                { maxLength: 150 },
              )}
              {campo(
                'fechaInicio',
                'Fecha de inicio',
                'Selecciona el primer día.',
                { type: 'date' },
              )}
              {campo(
                'fechaFin',
                'Fecha de finalización',
                'Selecciona el último día.',
                { type: 'date' },
              )}
            </div>
            {campo(
              'objetivo',
              'Objetivo del desplazamiento',
              'Comienza con un verbo como realizar, brindar o asesorar.',
              { filas: 3, maxLength: 2000 },
            )}
          </fieldset>
          <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
            <legend>Obligaciones del contrato</legend>
            <p className="ayuda">
              Elige de una a tres obligaciones de tu perfil.
            </p>
            {!contexto.perfil.obligaciones?.length && (
              <p>
                Agrega obligaciones en tu perfil para poder seleccionarlas aquí.
              </p>
            )}
            {contexto.perfil.obligaciones?.map(item => {
              const marcada = agenda.obligaciones.includes(item.id);
              return (
                <label className="opcion-obligacion" key={item.id}>
                  <input
                    type="checkbox"
                    checked={marcada}
                    disabled={!marcada && agenda.obligaciones.length >= 3}
                    onChange={() =>
                      cambiar(
                        'obligaciones',
                        marcada
                          ? agenda.obligaciones.filter(
                              valor => valor !== item.id,
                            )
                          : [...agenda.obligaciones, item.id],
                      )
                    }
                  />
                  {item.texto}
                </label>
              );
            })}
            {errores.obligaciones && (
              <p className="mensaje-error" role="alert">
                {errores.obligaciones}
              </p>
            )}
          </fieldset>
          <section aria-label="Detalle diario">
            {agenda.dias.map((dia, indice) => <TarjetaDia key={dia.fecha} dia={dia} indice={indice}
              municipios={contexto.config.municipios}
              bloqueado={guardando || soloLectura} errores={errores}
              puedeCopiar={indice > 0 && agenda.dias[indice - 1].actividades.length > 0}
              alCopiar={() => cambiar('dias', agenda.dias.map(item => item === dia
                ? { ...item, actividades: copiarActividades(agenda.dias[indice - 1].actividades) } : item))}
              alCambiar={actualizar => setAgenda(actual => ({
                ...actual, dias: actual.dias.map(item => item.fecha === dia.fecha ? actualizar(item) : item),
              }))}/>)}
          </section>
          <CamposGastos gastos={agenda.gastos} tipo="contratista" alCambiar={gastos => cambiar('gastos', gastos)}
            bloqueado={guardando || soloLectura}/>
          <ResumenLiquidacion {...liquidacion}/>
          <button className="btn" disabled={guardando || soloLectura}>
            {guardando ? 'Guardando…' : 'Guardar borrador'}
          </button>
          {idGuardado && JSON.stringify(agenda) === base && (
            <Link className="btn secundario" to={`/agendas/${idGuardado}/detalle`}>Revisar agenda</Link>
          )}
        </form>
      )}
      <DialogoCambios bloqueo={bloqueo} />
    </article>
  );
}
