// ARCHIVO: src/componentes/diseno/LayoutPublico.jsx
// PARA QUÉ SIRVE: el marco de las pantallas PÚBLICAS (hoy solo "Ingresar"): encabezado sin menú y pie.

import { Outlet } from "react-router-dom";
import Encabezado from "./Encabezado";
import Pie from "./Pie";
import "./diseno.css";

export default function LayoutPublico() {
  return (
    <>
      {/* Sin la propiedad conMenu: aún no hay usuario, así que no hay menú. */}
      <Encabezado />
      <div className="cuerpo">
        {/* La pantalla (Ingresar) se centra en el espacio disponible. */}
        <main className="contenido-centrado">
          <Outlet />
        </main>
      </div>
      <Pie />
    </>
  );
}
