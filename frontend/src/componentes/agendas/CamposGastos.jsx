import CampoAgenda from '../ui/CampoAgenda';

const opciones = entradas => entradas.map(([valor, texto]) => ({ valor, texto }));
const medios = opciones([['terrestre','Terrestre'],['aereo','Aéreo'],['fluvial','Fluvial'],['propio','Vehículo propio']]);
const financiacion = opciones([['ninguna','Sin financiación de terceros'],['parcial','Financiación parcial'],['total','Financiación total']]);

export default function CamposGastos({ gastos = {}, tipo, alCambiar, bloqueado, vehiculoSena }) {
  const campo = (nombre, etiqueta, props = {}) => <CampoAgenda
    nombre={`gasto-${nombre}`} etiqueta={etiqueta} valor={gastos[nombre]}
    alCambiar={valor => alCambiar({ ...gastos, [nombre]: valor })} {...props}/>;
  const numero = { type: 'number', min: 0, step: 1 };
  const moneda = { ...numero, step: .01 };
  return <fieldset className="seccion-agenda" disabled={bloqueado}>
    <legend>Datos para estimar los gastos</legend>
    <div className="rejilla-agenda">
      {campo('financiacionTerceros','Financiación', { opciones: financiacion })}
      {gastos.financiacionTerceros !== 'total' && <>
        {tipo === 'contratista'
          ? campo('valorMensualizado','Valor mensualizado del contrato en COP',moneda)
          : campo('baseSalarial','Base salarial mensual en COP',moneda)}
        {campo('noches','Noches de pernoctación',numero)}
        {campo('viajesIdaRegreso','Viajes completos de ida y regreso',numero)}
        {campo('viajesUnSentido','Viajes de un solo sentido',numero)}
        {!vehiculoSena && campo('medio','Medio para el cálculo de transporte',{ opciones: medios })}
        {!vehiculoSena && gastos.medio === 'propio' && campo('kilometrosPorViaje','Distancia de sede a destino en kilómetros',{ ...numero, step: .01 })}
        {!vehiculoSena && ['aereo','terrestre'].includes(gastos.medio) && <label className="control-check">
          <input type="checkbox" checked={!!gastos.tiquetesCubiertos}
            onChange={e => alCambiar({ ...gastos, tiquetesCubiertos: e.target.checked })}/>
          Tiquetes cubiertos por la entidad
        </label>}
        {gastos.financiacionTerceros === 'parcial' && <>
          {campo('aporteTercero','Aporte de terceros en COP',moneda)}
          {campo('justificacionTerceros','Justificación del gasto adicional',{ filas: 3, maxLength: 2000 })}
        </>}
      </>}
    </div>
  </fieldset>;
}

