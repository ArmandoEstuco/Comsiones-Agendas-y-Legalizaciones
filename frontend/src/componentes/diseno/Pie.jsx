// ARCHIVO: src/componentes/diseno/Pie.jsx
// PARA QUÉ SIRVE: el pie de página azul oscuro con enlaces rápidos, soporte y datos del proyecto (tarea S1-T08).
// Antes estaba copiado y pegado en index.html e inicio.html; ahora se escribe una sola vez.

// Link es el enlace de React Router: cambia de página sin recargar todo el sitio.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MODO_DEMO } from "../../config/modo";
import { api } from "../../servicios/api";
import "./diseno.css";

export default function Pie() {
  // Calculamos el año actual para el "copyright" (antes estaba escrito a mano: 2026).
  const anioActual = new Date().getFullYear();
  const [estadoServicio, setEstadoServicio] = useState(
    MODO_DEMO ? "demo" : "comprobando",
  );

  useEffect(() => {
    if (MODO_DEMO) return;

    api("/salud")
      .then(({ estado, base_datos }) => {
        setEstadoServicio(
          estado === "ok" && base_datos === "conectada"
            ? "en-linea"
            : "no-disponible",
        );
      })
      .catch(() => setEstadoServicio("no-disponible"));
  }, []);

  const textosEstado = {
    demo: "Modo demo local",
    comprobando: "Verificando servicio",
    "en-linea": "En línea",
    "no-disponible": "Servicio no disponible",
  };

  return (
    // <footer> es la etiqueta correcta para el pie de página.
    <footer className="pie">
      {/* Cuatro columnas que se acomodan solas según el ancho de la pantalla. */}
      <div className="pie-columnas">
        {/* Columna 1: quiénes somos. */}
        <section>
          <div className="pie-marca">
            {/* <br /> fuerza el salto de línea del nombre. */}
            <strong>
              Agendas, Comisiones
              <br />y Legalizaciones
            </strong>
          </div>
          <br />
          <p>Sistema para programar agendas, solicitar comisiones y legalizar gastos de forma rápida y organizada.</p>
          {/* Punto verde que parpadea para indicar que el sistema está en línea. */}
          <span className="estado" role="status" aria-live="polite">
            <span
              className={`punto-estado ${estadoServicio}`}
              aria-hidden="true"
            ></span>
            {textosEstado[estadoServicio]}
          </span>
        </section>

        {/* Columna 2: enlaces rápidos. Los que no existen todavía apuntan a "#". */}
        <section>
          <h3>Enlaces rápidos</h3>
          <ul>
            <li><Link to="/ingresar">Ingresar</Link></li>
          </ul>
        </section>

        {/* Columna 3: soporte (datos de ejemplo, cámbialos cuando tengamos los reales). */}
        <section>
          <h3>Soporte</h3>
          {/* &#128205; es el emoji de ubicación y &#128337; el del reloj. */}
          <p>&#128205; Centro de Biotecnología Industrial, Palmira, Colombia</p>
        </section>

        {/* Columna 4: datos del proyecto. */}
        <section>
          <h3>Proyecto</h3>
          <ul>
            <li>{MODO_DEMO ? "Demo Versión 1.0" : "Versión 1.0"}</li>
            <li>Desarrollado por desarrolladores SENA</li>
            {/* target="_blank" abre en otra pestaña; rel="noopener" es una medida de seguridad. */}
            <li><a href="https://www.sena.edu.co" target="_blank" rel="noopener noreferrer">Portal SENA</a></li>
          </ul>
        </section>
      </div>

      {/* Barra inferior: derechos reservados y enlaces legales. */}
      <div className="pie-inferior">
        <span>&copy; {anioActual} SENA - Derechos reservados</span>
      </div>
    </footer>
  );
}
