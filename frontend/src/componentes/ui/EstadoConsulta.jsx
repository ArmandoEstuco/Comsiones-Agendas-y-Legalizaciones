export default function EstadoConsulta({ cargando, error, recargar }) {
  if (cargando) return <p role="status" className="estado-consulta">Cargando información…</p>;
  if (error) return <div role="alert" className="alerta error">{error}
    <button type="button" className="enlace-boton" onClick={recargar}>Reintentar</button>
  </div>;
  return null;
}