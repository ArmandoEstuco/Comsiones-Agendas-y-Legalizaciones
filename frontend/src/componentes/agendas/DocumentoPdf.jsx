import { useEffect, useState } from 'react';

export default function DocumentoPdf({ obtener, titulo = 'Documento de agenda', nombre = 'Agenda.pdf' }) {
  const [abrir, setAbrir] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    setArchivo(null); setError('');
    if (!abrir) return;
    const controlador = new AbortController();
    let url;
    obtener(controlador.signal).then(({ blob, nombre: recibido }) => {
      if (controlador.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setArchivo({ url, nombre: recibido || nombre });
    }).catch(fallo => {
      if (!controlador.signal.aborted) setError(fallo.message);
    });
    return () => { controlador.abort(); if (url) URL.revokeObjectURL(url); };
  }, [abrir, obtener, nombre, intento]);
  return <section className="seccion-agenda documento-pdf"><div className="linea-estado"><h2>{titulo}</h2>
    <button type="button" className="btn secundario" aria-expanded={abrir} onClick={() => setAbrir(!abrir)}>{abrir ? 'Cerrar vista previa' : 'Ver PDF'}</button></div>
    {abrir && (error ? <div role="alert" className="alerta error">{error}
      <button type="button" className="enlace-boton" onClick={() => setIntento(valor => valor + 1)}>Reintentar PDF</button>
    </div> : !archivo ? <p role="status">Preparando documento…</p> : <>
      <a className="enlace-boton" href={archivo.url} download={archivo.nombre}>Descargar PDF</a>
      <object data={archivo.url} type="application/pdf" aria-label={titulo}><p>Descarga el PDF para verlo en tu dispositivo.</p></object>
    </>)}
  </section>;
}
