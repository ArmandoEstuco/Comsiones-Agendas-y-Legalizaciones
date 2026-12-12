// ARCHIVO: src/componentes/ui/CampoTexto.jsx
// PARA QUÉ SIRVE: una caja de texto con su etiqueta y su mensaje de error en rojo debajo.
//   <CampoTexto id="correo" etiqueta="Correo institucional" valor={correo}
//               alCambiar={(e) => setCorreo(e.target.value)} error="Mensaje de error" />

import "./ui.css";

// Props: id (une etiqueta y caja), etiqueta, valor y alCambiar (para controlar lo que se escribe),
// error (mensaje en rojo) y el resto (type, placeholder, autoComplete...) que va directo al <input>.
export default function CampoTexto({ id, etiqueta, valor, alCambiar, error = "", ...resto }) {
  return (
    <div className="campo">
      {/* "htmlFor" conecta la etiqueta con la caja: al tocar la etiqueta se activa la caja. */}
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={`${id}-error`}
        // El valor lo controla React: lo que se ve es siempre lo que hay en el estado.
        value={valor}
        // Cada vez que la persona escribe, avisamos al padre.
        onChange={alCambiar}
        // Si hay error, la caja recibe la clase "error" (borde rojo).
        className={error ? "error" : ""}
        {...resto}
      />
      {/* Mensaje de error: siempre se dibuja (aunque esté vacío) para reservar su espacio. */}
      <p id={`${id}-error`} className="mensaje-error" aria-live="polite">{error}</p>
    </div>
  );
}
