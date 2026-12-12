// ARCHIVO: src/ganchos/useEsMovil.js
// PARA QUÉ SIRVE: avisa si la pantalla es de celular (ancho de 768 px o menos).
// Es la versión React de lo que el Sprint 1 hacía con window.matchMedia en app.js (tarea S1-T08).

// useState guarda el valor; useEffect ejecuta código cuando el componente aparece o desaparece.
import { useEffect, useState } from "react";

// Consulta de CSS que describe "pantalla de celular". Debe coincidir con los @media de los archivos .css.
const CONSULTA_MOVIL = "(max-width: 768px)";

// Devuelve true si la pantalla es de celular y se actualiza sola si la persona cambia el tamaño de la ventana.
export function useEsMovil() {
  // Valor inicial: preguntamos al navegador si ahora mismo cumple la consulta.
  const [esMovil, setEsMovil] = useState(() => window.matchMedia(CONSULTA_MOVIL).matches);

  // Este efecto se ejecuta una sola vez, cuando el componente aparece.
  useEffect(() => {
    // Objeto que vigila la consulta.
    const vigilante = window.matchMedia(CONSULTA_MOVIL);
    // Función que se llama cada vez que el tamaño cruza los 768 px.
    const alCambiar = (evento) => setEsMovil(evento.matches);
    // Empezamos a escuchar los cambios.
    vigilante.addEventListener("change", alCambiar);
    // Al desaparecer el componente dejamos de escuchar (limpieza, para no gastar memoria).
    return () => vigilante.removeEventListener("change", alCambiar);
  }, []);

  // Entregamos el valor actual.
  return esMovil;
}
