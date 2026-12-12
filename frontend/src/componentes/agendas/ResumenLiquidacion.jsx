const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });

export default function ResumenLiquidacion({ datos, cargando, error }) {
  const parcial = datos?.estado === 'incompleta';
  const tieneImporte = datos?.total != null && String(datos.total).trim() !== '' &&
    Number.isFinite(Number(datos.total)) && (!parcial || datos.conceptos.length > 0);
  return <section className="seccion-agenda resumen-liquidacion" aria-labelledby="titulo-liquidacion" aria-busy={cargando}>
    <h2 id="titulo-liquidacion">Liquidación estimada</h2>
    {cargando ? <p role="status">Consultando valores…</p> : error ? <p role="alert" className="alerta error">{error}</p> : !datos ? <p>Selecciona el destino y las fechas para consultar los gastos.</p> : <>
      {datos.demo && <p className="nota-demo">Importes de demostración.</p>}
      {(datos.categoria || datos.nivel) && <p>{[datos.categoria && 'Categoría '+datos.categoria,datos.nivel && 'Nivel '+datos.nivel].filter(Boolean).join(' · ')}</p>}
      {datos.conceptos.length > 0 && <div className="tabla-responsive" role="region" aria-label="Conceptos reconocidos" tabIndex={0}><table><thead><tr><th>Concepto</th><th>Cantidad</th><th>Valor unitario</th><th>Subtotal</th></tr></thead>
        <tbody>{datos.conceptos.map((c,i) => <tr key={i}><td>{c.concepto}</td><td>{c.cantidad}</td><td>{pesos.format(c.valorUnitario)}</td><td>{pesos.format(c.subtotal)}</td></tr>)}</tbody></table></div>}
      {Number(datos.aporteTerceroAplicado) > 0 && <p>Aporte de terceros descontado: {pesos.format(datos.aporteTerceroAplicado)}</p>}
      {tieneImporte ? <p className="total-liquidacion">{parcial ? 'Subtotal conocido' : 'Total estimado'} <output>{pesos.format(datos.total)}</output></p>
        : <p role="status"><strong>Importe pendiente de cálculo</strong></p>}
      {!!datos.pendientes?.length && <div className="aviso-calculo"><strong>Información pendiente para completar la liquidación</strong><ul>{datos.pendientes.map((p,i) => <li key={i}>{p}</li>)}</ul></div>}
      {typeof datos.fuente === 'string' && <p className="ayuda">{datos.fuente}</p>}
    </>}
  </section>;
}
