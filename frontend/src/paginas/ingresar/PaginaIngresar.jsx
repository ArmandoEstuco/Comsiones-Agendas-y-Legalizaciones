import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAutenticacion } from '../../contexto/AutenticacionContexto';
import { validarCorreo, validarClave } from '../../utilidades/validaciones';
import CampoTexto from '../../componentes/ui/CampoTexto';
import { MODO_DEMO } from '../../config/modo';
import logoSena from '../../assets/logo_sena1.jpeg';
import './Ingresar.css';
export default function PaginaIngresar() {
  const [correo, setCorreo] = useState(''),
    [clave, setClave] = useState(''),
    [mantener, setMantener] = useState(false);
  const [errores, setErrores] = useState({}),
    [error, setError] = useState(''),
    [enviando, setEnviando] = useState(false);
  const {
    estaAutenticado,
    cargando,
    ingresar,
    error: errorConexion,
    consultar,
  } = useAutenticacion();
  const location = useLocation();
  if (cargando) return <p role="status">Comprobando sesión…</p>;
  if (estaAutenticado) return <Navigate to={location.state?.desde || '/inicio'} replace />;
  async function enviar(event) {
    event.preventDefault();
    setError('');
    const next = { correo: validarCorreo(correo), clave: validarClave(clave) };
    setErrores(next);
    if (next.correo || next.clave) return;
    setEnviando(true);
    try {
      await ingresar(correo.trim().toLowerCase(), clave, mantener);
    } catch (e) {
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="ingreso-institucional">
      <section className="bienvenida-ingreso" aria-labelledby="titulo-sical">
        <div className="logo-ingreso">
          <img className="marca-sena" src={logoSena} alt="SENA" />
        </div>
        <h1 id="titulo-sical">¡Bienvenido a SICAL!</h1>
        <p className="subtitulo-ingreso">Sistema de Comisiones, Agendas y Legalizaciones.</p>
        <p className="lema-ingreso">Simplificamos tus procesos, optimizamos tu tiempo.</p>
        <p className="centro-ingreso">
          <strong>Centro de Biotecnología Industrial.</strong>
          <span>Palmira – Valle del Cauca.</span>
        </p>
      </section>
      <section className="tarjeta-login" aria-labelledby="titulo-ingreso">
        <h2 id="titulo-ingreso">Ingresa</h2>
        <p className="descripcion-login">
          Accede con tu correo institucional y tu contraseña.
        </p>
        {errorConexion && (
          <div role="alert" className="alerta error">
            {errorConexion}{' '}
            <button type="button" onClick={consultar}>
              Reintentar
            </button>
          </div>
        )}
        <form onSubmit={enviar} noValidate aria-busy={enviando}>
          <CampoTexto
            id="correo"
            etiqueta="Correo institucional"
            type="email"
            autoComplete="username"
            placeholder="usuario@sena.edu.co"
            valor={correo}
            alCambiar={e => setCorreo(e.target.value)}
            error={errores.correo}
            disabled={enviando}
          />
          <CampoTexto
            id="clave"
            etiqueta="Contraseña"
            type="password"
            autoComplete="current-password"
            valor={clave}
            alCambiar={e => setClave(e.target.value)}
            error={errores.clave}
            disabled={enviando}
          />
          <label className="recordar">
            <input
              type="checkbox"
              checked={mantener}
              onChange={e => setMantener(e.target.checked)}
              disabled={enviando}
            />
            Mantener sesión
          </label>
          <p className="ayuda">
            En un equipo compartido deja esta opción desmarcada.
          </p>
          {error && (
            <p className="alerta error" role="alert">
              {error}
            </p>
          )}
          <button className="btn" type="submit" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
        {MODO_DEMO && <details className="cuentas-demo">
          <summary>Cuentas de prueba</summary>
          <p>
            Contraseña para todas las cuentas <strong>Demo2026!</strong>
          </p>
          <ul>
            {[
              ['Funcionario', 'luna'],
              ['Contratista', 'contratista'],
              ['Administrador', 'admin'],
              ['Supervisor', 'carlos'],
              ['Viáticos', 'viaticos'],
              ['Subdirección', 'subdirector'],
            ].map(([rol, cuenta]) => (
              <li key={cuenta}>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => {
                    setCorreo(cuenta + '@sena.edu.co');
                    setClave('Demo2026!');
                    setErrores({});
                    setError('');
                  }}
                >
                  {rol}
                </button>
              </li>
            ))}
          </ul>
        </details>}
      </section>
    </div>
  );
}
