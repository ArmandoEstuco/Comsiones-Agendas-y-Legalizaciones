import CampoAgenda from '../ui/CampoAgenda';

export const gastosIniciales = {
  medio:'terrestre', noches:'0', viajesIdaRegreso:'1', viajesUnSentido:'0', financiacionTerceros:'ninguna',
};
export default function GastosAgenda({ agenda, cambiar, bloqueado }) {
  const funcionario = agenda.tipoAgenda !== 'contratista';
  const gastos = { ...gastosIniciales,...agenda.gastos };
  function actualizar(k,v) { cambiar('gastos', { ...gastos, [k]:v }); }
  function campo(k,label,props={}) {
    return <CampoAgenda nombre={'gasto-'+k} etiqueta={label} valor={gastos[k]} alCambiar={v => actualizar(k,v)} {...props}/>;
  }
  const entero = { type:'number', min:0, step:1 };
  const moneda = { type:'number', min:0, step:'0.01' };
  return <fieldset className="seccion-agenda" disabled={bloqueado}><legend>Gastos del desplazamiento</legend>
    <div className="rejilla-agenda">
      {funcionario ? campo('baseSalarial','Base salarial mensual (COP)', moneda) : campo('valorMensualizado','Valor mensualizado del contrato (COP)', moneda)}
      {campo('noches','Noches de pernoctación', entero)}
      {campo('medio','Medio principal', { opciones:[['terrestre','Terrestre'],['aereo','Aéreo'],['fluvial','Fluvial'],['propio','Vehículo propio']].map(([valor,texto]) => ({ valor,texto })) })}
      {campo('viajesIdaRegreso','Viajes de ida y regreso', entero)}
      {campo('viajesUnSentido','Trayectos adicionales de un solo sentido', entero)}
      {gastos.medio === 'propio' && campo('kilometrosPorViaje','Distancia sede–destino por viaje (km)', { type:'number', min:0, step:'0.01' })}
      {campo('financiacionTerceros','Financiación por terceros', { opciones:[['ninguna','Ninguna'],['parcial','Parcial'],['total','Total']].map(([valor,texto]) => ({ valor,texto })) })}
      {gastos.financiacionTerceros === 'parcial' && <>{campo('aporteTercero','Aporte de terceros (COP)', moneda)}{campo('justificacionTerceros','Justificación del aporte', { filas:2,maxLength:2000 })}</>}
      {gastos.medio === 'aereo' && <label className="control-check"><input type="checkbox" checked={!!gastos.tiquetesCubiertos} onChange={e => actualizar('tiquetesCubiertos',e.target.checked)}/>La entidad suministra los tiquetes</label>}
    </div>
  </fieldset>;
}