// ARCHIVO: src/componentes/diseno/LayoutApp.jsx
// PARA QUÉ SIRVE: el "marco" de todas las pantallas PRIVADAS (las que se ven después de ingresar):
// encabezado arriba, menú lateral a la izquierda, la pantalla en el centro y el pie abajo.
// Cada pantalla se dibuja dentro de <Outlet />, que es un "hueco" que React Router rellena según la ruta.

// useState guarda si el menú está abierto; useEffect reacciona cuando cambia entre celular y escritorio.
import { useEffect, useState } from "react";
// Outlet es el hueco donde aparece la pantalla actual.
import { Outlet } from "react-router-dom";
import Encabezado from "./Encabezado";
import MenuLateral from "./MenuLateral";
import Pie from "./Pie";
// Gancho que avisa si estamos en un celular.
import { useEsMovil } from "../../ganchos/useEsMovil";
import "./diseno.css";

export default function LayoutApp() {
  // ¿La pantalla es de celular?
  const esMovil = useEsMovil();
  // En escritorio el menú empieza visible; en celular empieza recogido (igual que en el Sprint 1).
  const [menuAbierto, setMenuAbierto] = useState(!esMovil);

  // Cada vez que la pantalla pasa de celular a escritorio (o al revés), reiniciamos el estado del menú.
  useEffect(() => {
    setMenuAbierto(!esMovil);
  }, [esMovil]);

  // Cambia el menú de abierto a cerrado y viceversa.
  function alternarMenu() {
    if (esMovil && !menuAbierto) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    // Usamos el valor anterior para evitar errores si hay varios clics seguidos.
    setMenuAbierto((anterior) => !anterior);
  }

  // En celular, al elegir una opción del menú lo cerramos para que no tape la pantalla.
  function alNavegar() {
    if (esMovil) setMenuAbierto(false);
  }

  return (
    // Fragmento <> </>: agrupa elementos sin crear una etiqueta extra en la página.
    <>
      <Encabezado conMenu menuAbierto={menuAbierto} alAlternarMenu={alternarMenu} />
      <div className="cuerpo">
        <MenuLateral abierto={menuAbierto} alNavegar={alNavegar} />
        {/* Aquí se dibuja la pantalla actual (Inicio, Municipios, etc.). */}
        <main className="contenido">
          <Outlet />
        </main>
      </div>
      <Pie />
    </>
  );
}
