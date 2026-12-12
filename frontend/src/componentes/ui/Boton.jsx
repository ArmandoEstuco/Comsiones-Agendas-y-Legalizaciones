// ARCHIVO: src/componentes/ui/Boton.jsx
// PARA QUÉ SIRVE: el botón estándar verde de la aplicación.
//   <Boton>Guardar</Boton>                          -> botón normal
//   <Boton completo tipo="submit">Ingresar</Boton>  -> ocupa todo el ancho y envía el formulario

import "./ui.css";

// Props: completo (todo el ancho), tipo (button/submit), children (el texto) y el resto (onClick, disabled...) va al <button>.
export default function Boton({ completo = false, tipo = "button", children, ...resto }) {
  // Si pidieron ancho completo agregamos esa clase; si no, solo la base.
  const clases = completo ? "btn btn-completo" : "btn";
  return (
    <button type={tipo} className={clases} {...resto}>
      {children}
    </button>
  );
}
