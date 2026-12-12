import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { hoyLocal } from '../../agendas/modeloAgenda';
import { api } from '../../servicios/api';
import { CATALOGOS } from '../../config/catalogos';
import Alerta from '../../componentes/ui/Alerta';
import Confirmacion from '../../componentes/ui/Confirmacion';
import './Parametros.css';
const money = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
});
const labels = {
  terrestre: 'Terrestre',
  aereo: 'Aéreo',
  fluvial: 'Fluvial',
  peaje: 'Peaje',
  dia: 'Por día',
  desplazamiento: 'Por desplazamiento',
};
function initial(config) {
  return Object.fromEntries(
    config.fields.map(f => [
      f.key,
      f.type === 'checkbox' ? true : f.type === 'date' ? hoyLocal() : '',
    ]),
  );
}
export default function PaginaParametros({ recurso }) {
  const config = CATALOGOS[recurso],
    navigate = useNavigate(),
    heading = useRef(null);
  const [rows, setRows] = useState([]),
    [references, setReferences] = useState({ municipios: [], usuarios: [] });
  const [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(''),
    [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null),
    [form, setForm] = useState(() => initial(config)),
    [open, setOpen] = useState(false);
  const [errors, setErrors] = useState({}),
    [formError, setFormError] = useState(''),
    [notice, setNotice] = useState(null);
  const [deleting, setDeleting] = useState(null),
    [deleteError, setDeleteError] = useState(''),
    [query, setQuery] = useState('');
  const clearNotice = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (notice?.tipo !== 'exito') return;
    const temporizador = window.setTimeout(clearNotice, 4500);
    return () => window.clearTimeout(temporizador);
  }, [notice, clearNotice]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [records, municipios, usuarios] = await Promise.all([
        api(`/admin/${recurso}`),
        recurso === 'transportes'
          ? api('/admin/municipios')
          : Promise.resolve([]),
        config.userRole
          ? api(`/admin/usuarios?rol=${config.userRole}`)
          : Promise.resolve([]),
      ]);
      setRows(records);
      setReferences({ municipios, usuarios });
      return true;
    } catch (e) {
      if (e.status === 403) navigate('/sin-permiso');
      setLoadError(e.message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [recurso, config.userRole, navigate]);
  useEffect(() => {
    load();
  }, [load]);
  function begin(row = null) {
    setEditing(row);
    setForm(
      row
        ? Object.fromEntries(
            config.fields.map(f => [
              f.key,
              f.type === 'date'
                ? String(row[f.key]).slice(0, 10)
                : (row[f.key] ?? ''),
            ]),
          )
        : initial(config),
    );
    setErrors({});
    setFormError('');
    setOpen(true);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function cancel() {
    setOpen(false);
    setEditing(null);
    setErrors({});
    setFormError('');
  }
  async function save(event) {
    event.preventDefault();
    setFormError('');
    const issues = {};
    for (const field of config.fields) {
      if (field.type === 'checkbox') continue;
      const value = String(form[field.key] ?? '').trim();
      if (!value) issues[field.key] = 'Completa este campo.';
      else if (field.maxLength && value.length > field.maxLength)
        issues[field.key] = `Máximo ${field.maxLength} caracteres.`;
      else if (field.type === 'number' && !/^\d{1,10}(\.\d{1,2})?$/.test(value))
        issues[field.key] =
          'Escribe un valor no negativo con máximo dos decimales.';
    }
    setErrors(issues);
    if (Object.keys(issues).length) return;
    setBusy(true);
    try {
      const data = await api(
        `/admin/${recurso}${editing ? `/${editing[config.id]}` : ''}`,
        { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) },
      );
      cancel();
      setNotice({ tipo: 'exito', mensaje: data.mensaje });
      await load();
    } catch (e) {
      setFormError(e.message);
      setNotice({ tipo: 'error', mensaje: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setDeleteError('');
    try {
      const data = await api(`/admin/${recurso}/${deleting[config.id]}`, {
        method: 'DELETE',
      });
      setDeleting(null);
      setNotice({ tipo: 'exito', mensaje: data.mensaje });
      await load();
    } catch (e) {
      setDeleteError(e.message);
      setNotice({ tipo: 'error', mensaje: e.message });
    } finally {
      setBusy(false);
    }
  }
  function options(field) {
    if (field.options) return field.options;
    if (field.source === 'municipios')
      return references.municipios
        .filter(
          x => x.activo || String(x.id_municipio) === String(form[field.key]),
        )
        .map(x => [
          x.id_municipio,
          `${x.nombre} · ${x.departamento}${x.activo ? '' : ' (inactivo)'}`,
        ]);
    return references.usuarios.map(x => [
      x.documento_usuario,
      `${x.nombres} ${x.apellidos} · ${x.documento_usuario}`,
    ]);
  }
  function cell(row, key) {
    if (key === 'activo')
      return (
        <span
          className={`estado-registro ${row.activo ? 'vigente' : 'inactivo'}`}
        >
          {row.activo ? 'Activo' : 'Inactivo'}
        </span>
      );
    if (key === 'persona') return `${row.nombres} ${row.apellidos}`;
    if (key === 'valor') return money.format(Number(row.valor));
    if (key === 'vigente_desde') return String(row[key]).slice(0, 10);
    return labels[row[key]] || row[key];
  }
  const filtered = rows.filter(row =>
    Object.values(row)
      .join(' ')
      .toLocaleLowerCase('es')
      .includes(query.toLocaleLowerCase('es')),
  );
  return (
    <section className="parametros">
      <p className="etiqueta-seccion">Administración / Parametrización</p>
      <div className="cabecera-parametros">
        <div>
          <h1>{config.titulo}</h1>
          <p>{config.descripcion}</p>
        </div>
        <button
          className="btn"
          type="button"
          onClick={() => begin()}
          disabled={loading || busy}
        >
          Nuevo registro
        </button>
      </div>
      <Alerta
        mensaje={notice?.mensaje}
        tipo={notice?.tipo}
        alCerrar={clearNotice}
      />
      {loadError && (
        <div className="alerta error" role="alert">
          {loadError}
          <button type="button" onClick={load}>
            Reintentar
          </button>
        </div>
      )}
      {open && (
        <section
          className="panel-formulario"
          aria-labelledby="titulo-formulario"
        >
          <h2 id="titulo-formulario" ref={heading} tabIndex={-1}>
            {editing ? 'Editar' : 'Crear'} {config.singular}
          </h2>
          {recurso === 'ordenadores-gasto' && (
            <p className="ayuda">
              Si marcas Activo, el ordenador vigente anterior se desactivará al
              guardar.
            </p>
          )}
          <form onSubmit={save} noValidate aria-busy={busy}>
            <div className="campos-parametros">
              {config.fields.map(field => (
                <div
                  className={`campo ${field.type === 'checkbox' ? 'campo-check' : ''}`}
                  key={field.key}
                >
                  <label htmlFor={`param-${field.key}`}>
                    {field.label}
                    {field.type !== 'checkbox' ? ' *' : ''}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      id={`param-${field.key}`}
                      value={form[field.key]}
                      disabled={busy}
                      aria-invalid={!!errors[field.key]}
                      aria-describedby={`error-${field.key}`}
                      onChange={e =>
                        setForm({ ...form, [field.key]: e.target.value })
                      }
                      required
                    >
                      <option value="">Selecciona una opción</option>
                      {options(field).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'checkbox' ? (
                    <input
                      id={`param-${field.key}`}
                      type="checkbox"
                      checked={form[field.key]}
                      disabled={busy}
                      onChange={e =>
                        setForm({ ...form, [field.key]: e.target.checked })
                      }
                    />
                  ) : (
                    <input
                      id={`param-${field.key}`}
                      type={field.type || 'text'}
                      value={form[field.key]}
                      onChange={e =>
                        setForm({ ...form, [field.key]: e.target.value })
                      }
                      disabled={busy}
                      maxLength={field.maxLength}
                      min={field.min}
                      step={field.step}
                      aria-invalid={!!errors[field.key]}
                      aria-describedby={`error-${field.key}`}
                      required
                    />
                  )}
                  <p className="mensaje-error" id={`error-${field.key}`}>
                    {errors[field.key]}
                  </p>
                </div>
              ))}
            </div>
            {config.userRole && !references.usuarios.length && (
              <p role="status">
                No hay usuarios activos con el rol requerido. Carga primero los
                usuarios de prueba.
              </p>
            )}
            {formError && (
              <p role="alert" className="mensaje-error">
                {formError}
              </p>
            )}
            <div className="acciones">
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Guardando…' : 'Guardar'}
              </button>
              <button
                className="btn secundario"
                type="button"
                onClick={cancel}
                disabled={busy}
              >
                Cancelar
              </button>
            </div>
          </form>
        </section>
      )}
      <div className="barra-tabla">
        <label htmlFor="buscar">
          Buscar en {config.titulo.toLowerCase()}
          <input
            id="buscar"
            type="search"
            placeholder="Escribe para filtrar…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
        <p>{filtered.length} registro(s)</p>
      </div>
      {loading ? (
        <p role="status">Cargando registros…</p>
      ) : (
        <div
          className="tabla-responsive"
          tabIndex={0}
          role="region"
          aria-label={`Tabla de ${config.titulo}`}
        >
          <table>
            <caption className="solo-lectores">
              Registros de {config.titulo}
            </caption>
            <thead>
              <tr>
                {config.columns.map(([key, label]) => (
                  <th scope="col" key={key}>
                    {label}
                  </th>
                ))}
                <th scope="col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(row => (
                <tr key={row[config.id]}>
                  {config.columns.map(([key]) => (
                    <td key={key}>{cell(row, key)}</td>
                  ))}
                  <td>
                    <div className="acciones-fila">
                      <button
                        className="enlace-boton"
                        type="button"
                        onClick={() => begin(row)}
                        disabled={busy}
                      >
                        Editar
                      </button>
                      <button
                        className="enlace-boton eliminar"
                        type="button"
                        onClick={() => {
                          setDeleting(row);
                          setDeleteError('');
                        }}
                        disabled={busy}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={config.columns.length + 1}>
                    {query
                      ? 'No hay coincidencias.'
                      : 'Aún no hay registros. Usa Nuevo registro para comenzar.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <Confirmacion
        registro={deleting}
        ocupado={busy}
        error={deleteError}
        alCancelar={() => setDeleting(null)}
        alConfirmar={remove}
      />
    </section>
  );
}
