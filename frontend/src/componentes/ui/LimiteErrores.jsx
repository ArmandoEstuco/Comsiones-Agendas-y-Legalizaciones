import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class LimiteErrores extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="contenido pagina-estado" role="alert">
        <section className="estado-sistema">
          <h1>No fue posible mostrar esta página</h1>
          <p>Los datos recibidos no pudieron procesarse. Intenta cargar la página nuevamente.</p>
          <div className="estado-acciones">
            <button className="btn" type="button" onClick={() => window.location.reload()}>
              Reintentar
            </button>
            <Link className="enlace-boton" to="/inicio">
              Volver al inicio
            </Link>
          </div>
        </section>
      </main>
    );
  }
}
