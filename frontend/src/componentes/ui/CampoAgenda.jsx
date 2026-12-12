// Un mismo componente da a los campos del Sprint 4 etiqueta, ayuda y errores accesibles.
export default function CampoAgenda({ nombre, etiqueta, valor, alCambiar, error, ayuda, opciones, filas, ...props }) {
  const comunes = { id: nombre, name: nombre, value: valor ?? '', onChange: evento => alCambiar(evento.target.value), 'aria-invalid': !!error, 'aria-describedby': `${nombre}-ayuda ${nombre}-error`, ...props };
  return <div className="campo-agenda">
    {/* La etiqueta también enfoca el control cuando se hace clic sobre ella. */}
    <label htmlFor={nombre}>{etiqueta}</label>
    {/* Se elige el control según los datos que necesita la pantalla. */}
    {opciones ? <select {...comunes}><option value="">Selecciona una opción</option>{opciones.map(opcion => <option key={opcion.valor} value={opcion.valor}>{opcion.texto}</option>)}</select> : filas ? <textarea {...comunes} rows={filas} /> : <input {...comunes} />}
    {/* La ayuda y el error permanecen asociados al campo para lectores de pantalla. */}
    <small id={`${nombre}-ayuda`}>{ayuda || ''}</small>
    <p className="mensaje-error" id={`${nombre}-error`} aria-live="polite">{error || ''}</p>
  </div>;
}
