// ARCHIVO: src/paginas/en-construccion/PaginaEnConstruccion.jsx
// PARA QUÉ SIRVE: pantalla temporal para las opciones del menú que todavía no se han construido.
// Así ningún botón lleva a una página rota. Santiago crea las 10 páginas reales en S1-T13 y otras
// tareas; cuando una esté lista, solo se cambia su ruta en src/rutas/rutas.jsx.

import "../../componentes/ui/ui.css";

// Props: "titulo" es el nombre de la pantalla que aún no existe.
export default function PaginaEnConstruccion({ titulo }) {
  return (
    <section className="bienvenida">
      <p className="etiqueta-seccion">En construcción</p>
      <h1 className="saludo">{titulo}</h1>
      <p className="texto-bienvenida">Esta pantalla se construirá en uno de los próximos sprints.</p>
    </section>
  );
}
