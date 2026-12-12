import { useState } from 'react';
import { NavLink,useNavigate } from 'react-router-dom';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { accesosDe } from '../../config/roles';
import './diseno.css';
export default function MenuLateral({abierto,alNavegar}) {
  const {usuario,salir}=useAutenticacion(),navigate=useNavigate();
  const [error,setError]=useState(''),[cerrando,setCerrando]=useState(false);
  const opciones=[['Inicio','/inicio'],...(accesosDe(usuario)),['Notificaciones','/notificaciones'],['Mi perfil','/mi-perfil']];
  async function cerrar() {
    // El formulario puede cancelar el cierre antes de perder una edición.
    if (!window.dispatchEvent(new Event('sical:antes-cerrar-sesion', { cancelable: true }))) return;
    setCerrando(true);setError('');
    try { await salir();navigate('/ingresar',{replace:true}); }
    catch(e) { window.dispatchEvent(new Event('sical:cancelar-salida'));setError(e.message);setCerrando(false); }
  }
  return <nav aria-label="Menú principal" aria-hidden={!abierto} inert={!abierto} className={`menu-lateral ${abierto?'abierto':'cerrado'}`} id="menuLateral">
    {opciones.map(([texto,ruta])=><NavLink key={ruta} to={ruta} onClick={alNavegar} className={({isActive})=>isActive?'activo':''}>{texto}</NavLink>)}
    <button type="button" className="menu-boton-salir" onClick={cerrar} disabled={cerrando}>{cerrando?'Cerrando…':'Cerrar sesión'}</button>
    {error && <p role="alert">{error}</p>}
  </nav>;
}
