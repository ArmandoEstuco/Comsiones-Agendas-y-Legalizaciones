// Pantalla del funcionario y detalle diario: tareas de frontend S4-T08 a S4-T13.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import {
  nuevaAgenda,
  sincronizarDias,
  copiarActividades,
  construirSolicitud,
  validarAgenda,
  saleDespuesDelMediodia,
  fechasDelRango,
} from '../../agendas/modeloAgenda';
import {
  cargarConfiguracionAgenda,
  consultarAgenda,
  guardarAgendaFuncionario,
} from '../../servicios/agendaApi';
import { leerPerfil } from '../../servicios/perfilApi';
import { useLiquidacion } from '../../ganchos/useLiquidacion';
import CamposGastos from '../../componentes/agendas/CamposGastos';
import { useCambiosSinGuardar } from '../../ganchos/useCambiosSinGuardar';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import TarjetaDia from '../../componentes/agendas/TarjetaDia';
import ResumenLiquidacion from '../../componentes/agendas/ResumenLiquidacion';
import DialogoCambios from '../../componentes/agendas/DialogoCambios';
import Alerta from '../../componentes/ui/Alerta';
import './Agenda.css';

export default function PaginaAgendaFuncionario() {
  const { usuario } = useAutenticacion();
  const { id } = useParams();
  const [agenda, setAgenda] = useState(() => nuevaAgenda(usuario));
  const [baseGuardada, setBaseGuardada] = useState(() =>
    JSON.stringify(nuevaAgenda(usuario)),
  );
  const [configuracion, setConfiguracion] = useState({
    municipios: [],
    regionales: [],
    dependencias: [],
    ordenador: null,
  });
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [intentoCarga, setIntentoCarga] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState({});
  const [aviso, setAviso] = useState(null);
  const [idGuardado, setIdGuardado] = useState(id || null);
  const [departamento, setDepartamento] = useState('');
  const mensajeErrores = useRef(null);
  // El estado de carga no cuenta como edición hecha por el usuario.
  const hayCambios = !cargando && JSON.stringify(agenda) !== baseGuardada;
  const bloqueo = useCambiosSinGuardar(hayCambios);
  const soloLectura = Boolean(agenda.estado && !['Borrador', 'Devuelta'].includes(agenda.estado));
  const solicitud = construirSolicitud(agenda);
  const puedeConsultar =
    !cargando &&
    !!agenda.destinoId &&
    fechasDelRango(agenda.fechaInicio, agenda.fechaFin).length > 0;
  const liquidacionDisponible = configuracion.liquidacionDisponible !== false;
  const liquidacion = useLiquidacion(solicitud, puedeConsultar && liquidacionDisponible);

  useEffect(() => {
    const controlador = new AbortController();
    let vigente = true;
    setCargando(true);
    setErrorCarga('');
    Promise.all([
      cargarConfiguracionAgenda(controlador.signal),
      leerPerfil(controlador.signal),
      id ? consultarAgenda(id, controlador.signal) : Promise.resolve(null),
    ])
      .then(([config, perfil, respuesta]) => {
        if (!vigente) return;
        const palmira = config.municipios.find(
          item => item.nombre.toLowerCase() === 'palmira',
        );
        const inicial = nuevaAgenda(
          { ...usuario, ...perfil },
          palmira ? String(palmira.id_municipio) : '',
        );
        const borrador = respuesta
          ? { ...inicial, ...respuesta.agenda }
          : inicial;
        // Las justificaciones inactivas llegan como null y vuelven a ser texto editable.
        borrador.justificacionSalidaTarde ||= '';
        borrador.justificacionPersonaUnica ||= '';
        borrador.dias = borrador.dias.map(dia => ({
          ida: { origenId: borrador.origenId, destinoId: borrador.destinoId, medio: 'terrestre' },
          regreso: { origenId: borrador.destinoId, destinoId: borrador.origenId, medio: 'terrestre' },
          ...dia,
          actividades: dia.actividades.map(actividad => ({
            ...actividad,
            idLocal: actividad.idLocal || crypto.randomUUID(),
          })),
        }));
        setConfiguracion(config);
        setAgenda(borrador);
        setBaseGuardada(JSON.stringify(borrador));
        setIdGuardado(id || null);
        setDepartamento(
          config.municipios.find(
            item => String(item.id_municipio) === String(borrador.destinoId),
          )?.departamento || '',
        );
      })
      .catch(error => {
        if (vigente && error.name !== 'AbortError')
          setErrorCarga(error.message);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
      controlador.abort();
    };
  }, [id, usuario.documento, intentoCarga]);

  // Cada campo cambia solo su dato; las fechas regeneran las tarjetas por su fecha real.
  function cambiarDato(campo, valor) {
    let siguiente = { ...agenda, [campo]: valor };
    if (campo === 'destinoId')
      siguiente.dias = agenda.dias.map(dia => ({
        ...dia,
        ida: {
          ...dia.ida,
          destinoId:
            dia.ida.destinoId === agenda.destinoId ? valor : dia.ida.destinoId,
        },
        regreso: {
          ...dia.regreso,
          origenId:
            dia.regreso.origenId === agenda.destinoId
              ? valor
              : dia.regreso.origenId,
        },
      }));
    if (campo === 'fechaInicio' || campo === 'fechaFin') {
      const fechas = fechasDelRango(siguiente.fechaInicio, siguiente.fechaFin);
      const eliminaTrabajo =
        fechas.length &&
        agenda.dias.some(
          dia =>
            !fechas.includes(dia.fecha) &&
            dia.actividades.some(
              actividad =>
                actividad.descripcion ||
                actividad.horaInicio ||
                actividad.horaFin,
            ),
        );
      if (
        eliminaTrabajo &&
        !window.confirm(
          'El nuevo rango quitará días que ya tienen actividades. ¿Quieres continuar?',
        )
      )
        return;
      siguiente.dias = sincronizarDias(siguiente);
    }
    setAgenda(siguiente);
    setErrores({});
  }

  // Copiar únicamente actividades permite mantener rutas diferentes para cada jornada.
  function copiarDia(indice) {
    const destino = agenda.dias[indice];
    if (
      destino.actividades.some(
        actividad =>
          actividad.descripcion || actividad.horaInicio || actividad.horaFin,
      ) &&
      !window.confirm(
        'Las actividades actuales de este día se reemplazarán. ¿Quieres copiarlas?',
      )
    )
      return;
    setAgenda(actual => ({
      ...actual,
      dias: actual.dias.map((dia, posicion) =>
        posicion === indice
          ? {
              ...dia,
              actividades: copiarActividades(
                actual.dias[indice - 1].actividades,
              ),
            }
          : dia,
      ),
    }));
    setErrores({});
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (soloLectura || guardando) return;
    const encontrados = validarAgenda(agenda);
    setErrores(encontrados);
    if (Object.keys(encontrados).length) {
      setAviso({
        tipo: 'error',
        mensaje: 'Revisa los campos señalados antes de guardar.',
      });
      requestAnimationFrame(() => mensajeErrores.current?.focus());
      return;
    }
    setGuardando(true);
    try {
      const respuesta = await guardarAgendaFuncionario(
        construirSolicitud(agenda),
        idGuardado,
      );
      setIdGuardado(respuesta.id);
      setBaseGuardada(JSON.stringify(agenda));
      setAviso({
        tipo: 'exito',
        mensaje: respuesta.mensaje || 'Borrador guardado.',
      });
    } catch (error) {
      if (error.detalles && typeof error.detalles === 'object')
        setErrores(error.detalles);
      setAviso({ tipo: 'error', mensaje: error.message });
    } finally {
      setGuardando(false);
    }
  }

  // Este ayudante mantiene el mismo aspecto y validación en todos los campos generales.
  function campo(nombre, etiqueta, props = {}) {
    return (
      <CampoAgenda
        nombre={nombre}
        etiqueta={etiqueta}
        valor={agenda[nombre]}
        alCambiar={valor => cambiarDato(nombre, valor)}
        error={errores[nombre]}
        {...props}
      />
    );
  }
  const departamentos = [
    ...new Set(configuracion.municipios.map(item => item.departamento)),
  ].map(texto => ({ valor: texto, texto }));
  const destinos = configuracion.municipios
    .filter(item => !departamento || item.departamento === departamento)
    .map(item => ({ valor: String(item.id_municipio), texto: item.nombre }));
  if (cargando) return <p role="status">Cargando los datos de la agenda…</p>;
  if (errorCarga)
    return (
      <section className="bienvenida">
        <h1>No se pudo abrir la agenda</h1>
        <p role="alert">{errorCarga}</p>
        <button
          className="btn"
          onClick={() => setIntentoCarga(valor => valor + 1)}
        >
          Reintentar
        </button>
      </section>
    );

  return (
    <article className="agenda-funcionario">
      {/* El encabezado identifica el formulario y avisa si hay trabajo pendiente de guardar. */}
      <header className="cabecera-agenda">
        <p className="etiqueta-seccion">
          Agendas de desplazamiento · Funcionario
        </p>
        <h1>Crear agenda de desplazamiento</h1>
        <p>
          Completa los datos, organiza las actividades por día y consulta sus
          valores.
        </p>
        <span className="estado-borrador">
          {hayCambios
            ? 'Cambios sin guardar'
            : idGuardado
              ? 'Borrador guardado'
              : 'Nueva agenda'}
        </span>
      </header>
      <Alerta
        mensaje={aviso?.mensaje}
        tipo={aviso?.tipo}
        alCerrar={() => setAviso(null)}
      />
      <form onSubmit={guardar} noValidate>
        <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
          <legend>1. Datos del funcionario</legend>
          <div className="rejilla-agenda">
            {campo('nombreComisionado', 'Nombres y apellidos', {
              readOnly: true,
            })}
            {campo('documentoComisionado', 'Documento', { readOnly: true })}
            {campo('fechaElaboracion', 'Fecha de elaboración', {
              type: 'date',
              readOnly: true,
            })}
            <CampoAgenda
              nombre="ordenador"
              etiqueta="Ordenador del gasto"
              valor={
                configuracion.ordenador
                  ? `${configuracion.ordenador.nombre} · ${configuracion.ordenador.cargo}`
                  : 'Sin ordenador vigente'
              }
              alCambiar={() => {}}
              readOnly
            />
            {campo('direccionRegional', 'Dirección general o regional', {
              opciones: configuracion.regionales.map(texto => ({
                valor: texto,
                texto,
              })),
            })}
            {campo('dependencia', 'Dependencia o centro', {
              opciones: configuracion.dependencias.map(texto => ({
                valor: texto,
                texto,
              })),
            })}
          </div>
        </fieldset>
        <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
          <legend>2. Lugar y fechas de la comisión</legend>
          <div className="rejilla-agenda">
            <CampoAgenda
              nombre="departamento"
              etiqueta="Departamento"
              valor={departamento}
              opciones={departamentos}
              alCambiar={valor => {
                setDepartamento(valor);
                cambiarDato('destinoId', '');
              }}
            />
            {campo('destinoId', 'Ciudad o municipio de destino', {
              opciones: destinos,
            })}
            {campo('entidadDestino', 'Entidad o empresa de destino', {
              maxLength: 180,
            })}
            {campo('contactoDestino', 'Persona de contacto', {
              maxLength: 150,
            })}
            {campo('fechaInicio', 'Fecha de inicio', { type: 'date' })}
            {campo('fechaFin', 'Fecha de finalización', { type: 'date' })}
            {campo('horaSalida', 'Hora de salida', { type: 'time' })}
          </div>
          <p className="mensaje-error">{errores.fechas}</p>
          {campo('objetivo', 'Objetivo del desplazamiento', {
            filas: 3,
            maxLength: 2000,
            ayuda: 'Explica qué necesitas realizar durante la comisión.',
          })}
          {/* La justificación aparece solo cuando la salida es después del mediodía. */}
          {saleDespuesDelMediodia(agenda.horaSalida) &&
            campo(
              'justificacionSalidaTarde',
              'Justificación de salida después de las 12:00',
              { filas: 2, maxLength: 2000 },
            )}
          <fieldset className="opciones-agenda">
            <legend>¿Viaja una sola persona?</legend>
            {[
              [true, 'Sí'],
              [false, 'No'],
            ].map(([valor, texto]) => (
              <label key={texto}>
                <input
                  type="radio"
                  name="persona-unica"
                  checked={agenda.viajaSolo === valor}
                  onChange={() => cambiarDato('viajaSolo', valor)}
                />
                {texto}
              </label>
            ))}
          </fieldset>
          {agenda.viajaSolo &&
            campo(
              'justificacionPersonaUnica',
              'Justificación de persona única',
              { filas: 2, maxLength: 2000 },
            )}
          <fieldset className="opciones-agenda">
            <legend>¿Viaja en vehículo del SENA?</legend>
            {[
              [true, 'Sí'],
              [false, 'No'],
            ].map(([valor, texto]) => (
              <label key={texto}>
                <input
                  type="radio"
                  name="vehiculo-sena"
                  checked={agenda.usaVehiculoSena === valor}
                  onChange={() => cambiarDato('usaVehiculoSena', valor)}
                />
                {texto}
              </label>
            ))}
          </fieldset>
          {agenda.usaVehiculoSena && (
            <p className="nota-vehiculo">
              La consulta de valores mostrará peajes en lugar del transporte
              terrestre.
            </p>
          )}
        </fieldset>
        {/* La cantidad de tarjetas se deriva de las fechas, no de un número escrito a mano. */}
        <section aria-labelledby="titulo-detalle">
          <div className="titulo-detalle">
            <div>
              <p className="etiqueta-seccion">Planeación de la comisión</p>
              <h2 id="titulo-detalle">3. Detalle diario</h2>
            </div>
            <span>{agenda.dias.length} día(s)</span>
          </div>
          {!agenda.dias.length && (
            <p className="seccion-agenda">
              Selecciona las fechas para generar una tarjeta por día.
            </p>
          )}
          <p className="mensaje-error">{errores.dias}</p>
          {agenda.dias.map((dia, indice) => (
            <TarjetaDia
              key={dia.fecha}
              dia={dia}
              indice={indice}
              municipios={configuracion.municipios}
              vehiculoSena={agenda.usaVehiculoSena}
              admiteDesplazamientoInterno
              errores={errores}
              bloqueado={guardando || soloLectura}
              puedeCopiar={
                indice > 0 && agenda.dias[indice - 1].actividades.length > 0
              }
              alCopiar={() => copiarDia(indice)}
              alCambiar={actualizarDia =>
                setAgenda(actual => ({
                  ...actual,
                  dias: actual.dias.map(item =>
                    item.fecha === dia.fecha ? actualizarDia(item) : item,
                  ),
                }))
              }
            />
          ))}
        </section>
        <CamposGastos gastos={agenda.gastos} tipo="funcionario"
          alCambiar={gastos => cambiarDato('gastos', gastos)}
          bloqueado={guardando || soloLectura} vehiculoSena={agenda.usaVehiculoSena}/>
        <ResumenLiquidacion
          {...liquidacion}
          error={puedeConsultar && !liquidacionDisponible
            ? 'La liquidación está pendiente de las tarifas oficiales.'
            : liquidacion.error}
          vehiculoSena={agenda.usaVehiculoSena}
        />
        <fieldset className="seccion-agenda" disabled={guardando || soloLectura}>
          <legend>Observaciones</legend>
          {campo('observaciones', 'Información adicional', {
            filas: 2,
            maxLength: 2000,
          })}
        </fieldset>
        <div className="acciones-guardar">
          <p ref={mensajeErrores} tabIndex={-1} role="status">
            {Object.keys(errores).length
              ? 'Hay campos por corregir. Revisa los mensajes del formulario.'
              : 'El guardado conserva la agenda como borrador.'}
          </p>
          <button type="submit" className="btn" disabled={guardando || soloLectura}>
            {guardando ? 'Guardando…' : 'Guardar borrador'}
          </button>
          {idGuardado && !hayCambios && (
            <Link
              to={`/agendas/${idGuardado}/detalle`}
              className="btn secundario"
            >
              Revisar agenda
            </Link>
          )}
        </div>
      </form>
      <DialogoCambios bloqueo={bloqueo} />
    </article>
  );
}
