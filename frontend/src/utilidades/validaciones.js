// ARCHIVO: src/utilidades/validaciones.js
// PARA QUÉ SIRVE: funciones pequeñas que revisan datos y devuelven un mensaje de error (o "" si todo está bien).

import { DOMINIO_CORREO } from "../config/entorno.js";

// Regla del mockup 1: el correo debe terminar en @sena.edu.co.
export function validarCorreo(correo) {
  // Quitamos espacios y pasamos a minúsculas para comparar sin errores tontos.
  const limpio = correo.trim().toLowerCase();
  // Si cumple la regla, no hay error: devolvemos texto vacío.
  if (/^[^\s@]+@sena\.edu\.co$/.test(limpio)) return "";
  // Si no, devolvemos el mensaje que verá la persona en rojo debajo del campo.
  return `Debes usar tu correo institucional (${DOMINIO_CORREO}).`;
}

// La contraseña no puede estar vacía.
export function validarClave(clave) {
  return clave.length === 0 ? "Escribe tu contraseña." : "";
}
