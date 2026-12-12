// El router de datos permite detener una navegación si la agenda tiene cambios pendientes.
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
// La sesión y las rutas siguen siendo componentes compartidos con las pantallas anteriores.
import { AutenticacionProveedor } from './contexto/AutenticacionContexto';
import Rutas from './rutas/rutas';
import { MODO_DEMO } from './config/modo';
import LimiteErrores from './componentes/ui/LimiteErrores';
import './paginas/agendas/Agenda.css';
import './paginas/agendas/complementos.css';

// Crear el router una sola vez evita perder su estado en cada renderizado.
const router = createBrowserRouter([{
  path: '*',
  element: <AutenticacionProveedor>
    {/* La franja diferencia la simulación de una conexión real con PostgreSQL. */}
    <Rutas />
  </AutenticacionProveedor>,
}]);

// El proveedor muestra la ruta actual y habilita la protección de cambios sin guardar.
export default function App() {
  return (
    <LimiteErrores>
      <RouterProvider router={router} />
    </LimiteErrores>
  );
}
