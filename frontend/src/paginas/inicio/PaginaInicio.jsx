import { Link } from 'react-router-dom';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { accesosDe, NOMBRE_ROL } from '../../config/roles';
import './Inicio.css';
export default function PaginaInicio() {
  const { usuario } = useAutenticacion();
  return (
    <>
      <section className="bienvenida">
        <h1 className="saludo">Hola, {usuario.nombre}</h1>
        <p className="rol-actual">{usuario.esCoordinador ? 'Coordinador académico' : usuario.rol === 'comisionado' ? (usuario.tipo === 'contratista' ? 'Comisionado contratista' : 'Comisionado funcionario') : NOMBRE_ROL[usuario.rol]}</p>
        <p className="texto-bienvenida">
          {usuario.rol === 'administrador'
            ? 'Administra los parámetros que utiliza el equipo en sus agendas.'
            : 'Consulta las opciones disponibles para tu rol.'}
        </p>
      </section>
      <section className="seccion-accesos" aria-labelledby="tituloAccesos">
        <div className="titulo-seccion">
          <h2 id="tituloAccesos">¿Qué quieres hacer?</h2>
        </div>
        <div className="botones-rol">
          {accesosDe(usuario).map(([texto, ruta]) => (
            <Link className="boton-acceso" key={ruta} to={ruta}>
              {texto}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
