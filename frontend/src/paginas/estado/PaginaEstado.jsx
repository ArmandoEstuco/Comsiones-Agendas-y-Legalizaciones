import { Link } from 'react-router-dom';
export default function PaginaEstado({ tipo }) {
  return (
    <section className="bienvenida estado-pagina">
      <p className="etiqueta-seccion">
        {tipo === '403' ? 'Acceso restringido' : '404'}
      </p>
      <h1>{tipo === '403' ? 'No tienes permiso' : 'Página no encontrada'}</h1>
      <p>
        {tipo === '403'
          ? 'Tu rol no permite acceder a esta pantalla.'
          : 'La dirección que abriste no corresponde a una pantalla del sistema.'}
      </p>
      <Link className="btn" to="/inicio">
        Volver al inicio
      </Link>
    </section>
  );
}
