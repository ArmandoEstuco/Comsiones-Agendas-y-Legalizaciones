// Cada tarjeta maneja únicamente los datos del día que recibe como propiedad.
import CampoAgenda from '../ui/CampoAgenda';
import { fechaLegible, nuevaActividad } from '../../agendas/modeloAgenda';

// Los códigos coinciden con el contrato que recibirán los compañeros de backend.
const medios = [{ valor: 'terrestre', texto: 'Terrestre' }, { valor: 'aereo', texto: 'Aéreo' }, { valor: 'fluvial', texto: 'Fluvial' }];

export default function TarjetaDia({ dia, indice, municipios, vehiculoSena, errores, alCambiar, alCopiar, puedeCopiar, bloqueado, admiteDesplazamientoInterno }) {
  const opciones = municipios.map(item => ({ valor: String(item.id_municipio), texto: `${item.nombre} · ${item.departamento}` }));
  // Cambiar un trayecto conserva las actividades y la ruta del otro sentido.
  function cambiarTrayecto(tramo, campo, valor) {
    alCambiar(actual => ({ ...actual, [tramo]: { ...actual[tramo], [campo]: valor } }));
  }
  // El identificador evita editar otra fila si antes se borró una actividad.
  function cambiarActividad(id, campo, valor) {
    alCambiar(actual => ({
      ...actual,
      actividades: actual.actividades.map(actividad =>
        actividad.idLocal === id ? { ...actividad, [campo]: valor } : actividad,
      ),
    }));
  }
  return <section className="tarjeta-dia" aria-labelledby={`dia-${dia.fecha}`}>
    {/* El número y la fecha permiten ubicar rápidamente cada jornada. */}
    <div className="titulo-dia"><div><p className="etiqueta-seccion">Día {indice + 1}</p><h3 id={`dia-${dia.fecha}`}>{fechaLegible(dia.fecha)}</h3></div>
      {indice > 0 && <button type="button" className="btn secundario" onClick={alCopiar} disabled={!puedeCopiar || bloqueado}>Copiar actividades del día anterior</button>}
    </div>
    {/* Ida y regreso pueden tener municipios y medios diferentes. */}
    <div className="trayectos-dia">{['ida', 'regreso'].map(tramo => <fieldset key={tramo} disabled={bloqueado}>
      <legend>Ruta de {tramo}</legend>
      <CampoAgenda nombre={`${dia.fecha}-${tramo}-origen`} etiqueta="Origen" valor={dia[tramo].origenId} opciones={opciones} alCambiar={valor => cambiarTrayecto(tramo, 'origenId', valor)} />
      <CampoAgenda nombre={`${dia.fecha}-${tramo}-destino`} etiqueta="Destino" valor={dia[tramo].destinoId} opciones={opciones} alCambiar={valor => cambiarTrayecto(tramo, 'destinoId', valor)} />
      {vehiculoSena ? <p className="nota-vehiculo">Vehículo SENA: se consultarán peajes, sin transporte terrestre.</p> : <CampoAgenda nombre={`${dia.fecha}-${tramo}-medio`} etiqueta="Medio de transporte" valor={dia[tramo].medio} opciones={medios} alCambiar={valor => cambiarTrayecto(tramo, 'medio', valor)} />}
      <p className="mensaje-error" role="status">{errores[`${dia.fecha}.${tramo}`]}</p>
    </fieldset>)}</div>
    {/* Las actividades se editan directamente en su tarjeta. */}
    <h4>Actividades de la jornada</h4>
    {dia.actividades.map((actividad, numero) => <fieldset className="actividad-dia" key={actividad.idLocal} disabled={bloqueado}>
      <legend>Actividad {numero + 1}</legend>
      <div className="horas-actividad"><CampoAgenda nombre={`${actividad.idLocal}-inicio`} etiqueta="Hora de inicio" type="time" valor={actividad.horaInicio} alCambiar={valor => cambiarActividad(actividad.idLocal, 'horaInicio', valor)} /><CampoAgenda nombre={`${actividad.idLocal}-fin`} etiqueta="Hora de finalización" type="time" valor={actividad.horaFin} alCambiar={valor => cambiarActividad(actividad.idLocal, 'horaFin', valor)} /></div>
      <CampoAgenda nombre={`${actividad.idLocal}-descripcion`} etiqueta="Descripción de la actividad" filas={2} maxLength={2000} valor={actividad.descripcion} alCambiar={valor => cambiarActividad(actividad.idLocal, 'descripcion', valor)} error={errores[actividad.idLocal]} />
      {admiteDesplazamientoInterno && <label className="control-check">
        <input type="checkbox" checked={!!actividad.desplazamientoInterno}
          onChange={evento => cambiarActividad(actividad.idLocal, 'desplazamientoInterno', evento.target.checked)}/>
        Desplazamiento interno
      </label>}
      <button type="button" className="enlace-boton eliminar" onClick={() => alCambiar(actual => ({ ...actual, actividades: actual.actividades.filter(item => item.idLocal !== actividad.idLocal) }))}>Quitar actividad {numero + 1}</button>
    </fieldset>)}
    <p className="mensaje-error">{errores[`${dia.fecha}.actividades`]}</p>
    <button type="button" className="btn secundario" disabled={bloqueado} onClick={() => {
      const actividad = nuevaActividad();
      alCambiar(actual => ({ ...actual, actividades: [...actual.actividades, actividad] }));
    }}>Agregar actividad</button>
  </section>;
}
