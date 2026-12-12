// ARCHIVO: src/componentes/diseno/Encabezado.jsx
// Si "conMenu" es verdadero, muestra también el botón de tres rayitas que abre/cierra el menú lateral.
// (En la pantalla de ingreso no hay menú, porque todavía no hay usuario).
//
// FUTURO (S6-T09): aquí mismo, a la derecha, irá la campana de notificaciones con el número de no leídas.

// Importamos el logo como módulo: Vite se encarga de copiarlo y darle la ruta correcta al compilar.
import logoSena from "../../assets/logo_sena1.jpeg";
// Estilos compartidos de encabezado, menú, pie y cuerpo.
import "./diseno.css";

// Props (datos que recibe el componente): conMenu, menuAbierto y alAlternarMenu (función del padre).
export default function Encabezado({ conMenu = false, menuAbierto = false, alAlternarMenu }) {
  return (
    // <header> es la etiqueta correcta para la cabecera de la página.
    <header className="encabezado">
      {/* Solo dibujamos el botón de menú si nos lo piden. */}
      {conMenu && (
        <button
          // Clase para darle estilo de tres rayitas blancas.
          className="btn-menu"
          // "button" evita que actúe como botón de enviar formulario.
          type="button"
          // Texto para lectores de pantalla; cambia según el menú esté abierto o cerrado.
          aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
          // Le dice a los lectores de pantalla si el menú está desplegado.
          aria-expanded={menuAbierto}
          // Indica qué elemento controla este botón (el menú lateral).
          aria-controls="menuLateral"
          // Al hacer clic avisamos al padre para que abra o cierre el menú.
          onClick={alAlternarMenu}
        >
          {/* Las tres rayitas del botón (se dibujan con CSS). */}
          <span></span>
          <span></span>
          <span></span>
        </button>
      )}
      {/* Marca: círculo blanco con el logo y el nombre del sistema. */}
      <div className="marca">
        <span className="marca-circulo">
          {/* El logo mide 50 x 50 px; "alt" describe la imagen para lectores de pantalla. */}
          <img className="marca-sena" src={logoSena} alt="SENA" />
        </span>
        <span className="marca-texto">Agendas, Comisiones y Legalizaciones</span>
      </div>
    </header>
  );
}
