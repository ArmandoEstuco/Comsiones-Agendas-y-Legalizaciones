import "./paginas/parametros/Parametros.css";
// ARCHIVO: src/main.jsx
// PARA QUÉ SIRVE: es la puerta de entrada. index.html carga este archivo, y aquí le decimos a React
// que dibuje la aplicación dentro del <div id="raiz"> de index.html.

// StrictMode: modo de ayuda en desarrollo que avisa de errores comunes (no afecta a la versión final).
import { StrictMode } from "react";
// createRoot conecta React con el div de la página.
import { createRoot } from "react-dom/client";
// Estilos globales (colores, reinicio, tipo de letra).
import "./estilos/globales.css";
import App from "./App";

// Buscamos el div "raiz" y dibujamos la aplicación dentro.
createRoot(document.getElementById("raiz")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
