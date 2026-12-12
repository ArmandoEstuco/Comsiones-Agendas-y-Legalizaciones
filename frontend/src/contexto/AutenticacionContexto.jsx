import { createContext,useContext,useEffect,useState } from 'react';
import { api, eliminarToken, guardarToken, hayToken } from '../servicios/api';
import { MODO_DEMO } from '../config/modo';
const Contexto=createContext(null);
const ROLES={
  'Comisionado contratista':'comisionado',
  'Comisionado funcionario':'comisionado',
  'Coordinador académico':'comisionado',
  'Supervisor del contrato':'supervisor',
  'Área de viáticos':'viaticos',
  'Subdirector del centro':'subdirector',
  Administrador:'administrador',
};
function normalizarUsuario(usuario) {
  const contratista=usuario.rol==='Comisionado contratista';
  const funcionario=['Comisionado funcionario','Coordinador académico'].includes(usuario.rol);
  return {
    ...usuario,
    documento:usuario.documento||usuario.id,
    nombre:usuario.nombre||'',
    rol:ROLES[usuario.rol]||usuario.rol,
    esCoordinador:usuario.rol==='Coordinador académico',
    tipo:usuario.tipo||(contratista?'contratista':funcionario?'funcionario':undefined),
  };
}
export function AutenticacionProveedor({children}) {
  const [usuario,setUsuario]=useState(null),[cargando,setCargando]=useState(true),[error,setError]=useState('');
  async function consultar() {
    setCargando(true);setError('');
    if (!MODO_DEMO && !hayToken()) {
      setUsuario(null);setCargando(false);
      return;
    }
    try { const data=await api('/auth/yo');setUsuario(normalizarUsuario(data.usuario)); }
    catch(e) { setUsuario(null);if(![401,422].includes(e.status)) setError(e.message); }
    finally { setCargando(false); }
  }
  useEffect(()=>{
    consultar();
    const expirada=()=>{eliminarToken();setUsuario(null);};
    window.addEventListener('sical:sesion-expirada',expirada);
    return ()=>window.removeEventListener('sical:sesion-expirada',expirada);
  },[]);
  async function ingresar(correo,clave,mantenerSesion) {
    if (MODO_DEMO) {
      const data=await api('/auth/ingresar',{method:'POST',body:JSON.stringify({correo,clave,mantenerSesion})});
      setUsuario(normalizarUsuario(data.usuario));setError('');
      return;
    }
    eliminarToken();
    const data=await api('/auth/login',{method:'POST',body:JSON.stringify({correo,contrasena:clave})});
    guardarToken(data.token,mantenerSesion);
    try {
      const sesion=await api('/auth/yo');
      setUsuario(normalizarUsuario(sesion.usuario));setError('');
    } catch (fallo) {
      eliminarToken();
      throw fallo;
    }
  }
  async function salir() {
    await api('/auth/salir',{method:'POST'});
    eliminarToken();
    setUsuario(null);
  }
  return <Contexto.Provider value={{usuario,cargando,error,consultar,estaAutenticado:!!usuario,ingresar,salir}}>{children}</Contexto.Provider>;
}
export function useAutenticacion() {
  const context=useContext(Contexto);if(!context) throw new Error('Falta AutenticacionProveedor.');return context;
}
