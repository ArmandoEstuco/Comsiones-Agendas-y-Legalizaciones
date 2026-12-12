import { Navigate,Outlet,useLocation } from 'react-router-dom';
import { useAutenticacion } from '../contexto/AutenticacionContexto';
export default function RutaProtegida({roles, tipo, coordinacion = false}) {
  const {usuario,cargando}=useAutenticacion(),location=useLocation();
  if(cargando) return <main className="contenido" role="status">Comprobando sesión…</main>;
  if(!usuario) return <Navigate to="/ingresar" replace state={{desde:location.pathname}}/>;
  if(roles && !roles.includes(usuario.rol) && !(coordinacion && usuario.esCoordinador)) return <Navigate to="/sin-permiso" replace/>;
  if (tipo && usuario.tipo !== tipo) return <Navigate to="/sin-permiso" replace/>;
  return <Outlet/>;
}
