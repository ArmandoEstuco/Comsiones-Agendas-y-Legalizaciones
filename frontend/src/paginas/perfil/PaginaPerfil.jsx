import { useEffect, useRef, useState } from 'react';
import { leerPerfil, guardarPerfil } from '../../servicios/perfilApi';
import CampoAgenda from '../../componentes/ui/CampoAgenda';
import Alerta from '../../componentes/ui/Alerta';
import EstadoConsulta from '../../componentes/ui/EstadoConsulta';

const camposContrato = [
  ['numero', 'Número del contrato'],
  ['anio', 'Año', 'number'],
  ['vencimiento', 'Vencimiento', 'date'],
  ['objeto', 'Objeto del contrato'],
];

export default function PaginaPerfil() {
  const [perfil, setPerfil] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [leyendoFirma, setLeyendoFirma] = useState(false);
  const [intentoCarga, setIntentoCarga] = useState(0);
  const [errorCarga, setErrorCarga] = useState('');
  const perfilInicial = useRef(null);

  useEffect(() => {
    const controlador = new AbortController();
    setErrorCarga('');
    leerPerfil(controlador.signal)
      .then(datos => {
        if (controlador.signal.aborted) return;
        perfilInicial.current=datos;
        setPerfil(datos);
      })
      .catch(error => {
        if (!controlador.signal.aborted) setErrorCarga(error.message);
      });
    return () => controlador.abort();
  }, [intentoCarga]);

  function cambiar(campo, valor) {
    setPerfil(actual => ({ ...actual, [campo]: valor }));
  }

  // El archivo se lee en el navegador para mostrar la vista previa antes del guardado.
  function elegirFirma(evento) {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    if (
      !['image/png', 'image/jpeg'].includes(archivo.type) ||
      archivo.size > 1024 * 1024
    ) {
      evento.target.value = '';
      setAviso({
        tipo: 'error',
        mensaje: 'Selecciona una imagen PNG o JPG de máximo 1 MB.',
      });
      return;
    }
    setLeyendoFirma(true);
    setAviso(null);
    const lector = new FileReader();
    lector.onload = () => cambiar('firma', lector.result);
    lector.onerror = () =>
      setAviso({ tipo: 'error', mensaje: 'No se pudo leer la imagen.' });
    lector.onloadend = () => setLeyendoFirma(false);
    lector.readAsDataURL(archivo);
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (
      !String(perfil?.nombre||'').trim() ||
      !String(perfil?.apellidos||'').trim() ||
      (perfil.contrato &&
        (!String(perfil.contrato?.numero||'').trim() || !String(perfil.contrato?.anio||'').trim())) ||
      (perfil.obligaciones||[]).some(item => !String(item?.texto||'').trim())
    ) {
      setAviso({
        tipo: 'error',
        mensaje:
          'Completa los nombres, apellidos, número y año del contrato, y el texto de cada obligación.',
      });
      return;
    }
    setOcupado(true);
    try {
      const actualizado=await guardarPerfil(perfil, perfilInicial.current);
      perfilInicial.current=actualizado;
      setPerfil(actualizado);
      setAviso({
        tipo: 'exito',
        mensaje: 'Perfil guardado correctamente.',
      });
    } catch (error) {
      setAviso({ tipo: 'error', mensaje: error.message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <article className="agenda-funcionario">
      <header className="cabecera-agenda">
        <h1>Perfil y firma</h1>
        <p>Actualiza tus datos para reutilizarlos al crear una agenda.</p>
      </header>
      <Alerta {...aviso} alCerrar={() => setAviso(null)} />
      {!perfil && <EstadoConsulta cargando={!errorCarga} error={errorCarga}
        recargar={() => setIntentoCarga(valor => valor + 1)}/>}
      {perfil && (
        <form onSubmit={guardar}>
          <fieldset className="seccion-agenda" disabled={ocupado}>
            <legend>Datos personales</legend>
            <div className="rejilla-agenda">
              {['nombre', 'apellidos', 'telefono'].map(campo => (
                <CampoAgenda
                  key={campo}
                  nombre={campo}
                  etiqueta={
                    {
                      nombre: 'Nombres',
                      apellidos: 'Apellidos',
                      telefono: 'Teléfono',
                    }[campo]
                  }
                  valor={perfil[campo]}
                  alCambiar={valor => cambiar(campo, valor)}
                  maxLength={campo === 'telefono' ? 40 : 100}
                />
              ))}
              <CampoAgenda
                nombre="correoPerfil"
                etiqueta="Correo institucional"
                valor={perfil.correo}
                readOnly
              />
            </div>
          </fieldset>
          {perfil.tipo === 'contratista' && (
            <fieldset className="seccion-agenda" disabled={ocupado}>
              <legend>Contrato y obligaciones</legend>
              {!perfil.contrato && (
                <p className="ayuda">
                  Registra los datos de tu contrato. Solicita la vinculación del supervisor antes de enviar agendas.
                </p>
              )}
              <div className="rejilla-agenda">
                {camposContrato.map(([campo, etiqueta, type]) => (
                  <CampoAgenda
                    key={campo}
                    nombre={campo}
                    etiqueta={etiqueta}
                    type={type}
                    filas={campo === 'objeto' ? 3 : undefined}
                    valor={perfil.contrato?.[campo] || ''}
                    alCambiar={valor =>
                      cambiar('contrato', {
                        ...(perfil.contrato || {}),
                        [campo]: valor,
                      })
                    }
                  />
                ))}
              </div>
              {(perfil.obligaciones || []).map((item, indice) => (
                <div className="fila-obligacion" key={item.id}>
                  <CampoAgenda
                    nombre={'obligacion-' + item.id}
                    etiqueta={'Obligación ' + (indice + 1)}
                    filas={2}
                    valor={item.texto}
                    alCambiar={texto =>
                      cambiar(
                        'obligaciones',
                        perfil.obligaciones.map(obligacion =>
                          obligacion.id === item.id
                            ? { ...obligacion, texto }
                            : obligacion,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="enlace-boton"
                    onClick={() =>
                      cambiar(
                        'obligaciones',
                        perfil.obligaciones.filter(
                          obligacion => obligacion.id !== item.id,
                        ),
                      )
                    }
                  >
                    Quitar
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={!perfil.idContrato && !perfil.contrato}
                className="enlace-boton"
                onClick={() =>
                  cambiar('obligaciones', [
                    ...perfil.obligaciones,
                    { id: crypto.randomUUID(), texto: '' },
                  ])
                }
              >
                Agregar obligación
              </button>
            </fieldset>
          )}
          <fieldset
            className="seccion-agenda"
            disabled={ocupado || leyendoFirma}
          >
            <legend>Firma</legend>
            <label htmlFor="firma">Imagen de la firma</label>
            <input
              className="selector-firma"
              id="firma"
              type="file"
              accept="image/png,image/jpeg"
              onChange={elegirFirma}
            />
            <p className="ayuda">
              PNG o JPG de máximo 1 MB. Pulsa Guardar perfil para conservar la firma.
            </p>
            {perfil.firma && (
              <>
                <img
                  className="vista-firma"
                  src={perfil.firma}
                  alt="Vista previa de la firma"
                />
                <button
                  type="button"
                  className="enlace-boton"
                  onClick={() => {
                    cambiar('firma', '');
                    document.getElementById('firma').value = '';
                  }}
                >
                  Quitar firma
                </button>
              </>
            )}
          </fieldset>
          <button className="btn" disabled={ocupado || leyendoFirma}>
            Guardar perfil
          </button>
        </form>
      )}
    </article>
  );
}
