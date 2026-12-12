export const NOMBRE_ROL={comisionado:'Comisionado',supervisor:'Supervisor',administrador:'Administrador',viaticos:'Área de viáticos',subdirector:'Subdirector'};
const ACCESOS={
  comisionado:[['Mis agendas','/mi-agenda'],['Crear agenda de contratista','/agenda-contratista'],['Crear agenda de funcionario','/solicitar-comision'],['Mis legalizaciones','/mis-legalizaciones']],
  supervisor:[['Bandeja de revisión','/revision'],['Agendas del equipo','/agenda-equipo']],
  administrador:[['Municipios','/parametros/municipios'],['Valores de transporte','/parametros/transportes'],['Supervisores','/parametros/supervisores'],['Ordenador del gasto','/parametros/ordenadores-gasto']],
  viaticos:[['Bandeja de revisión','/revision']],
  subdirector:[['Agendas por firmar','/revision']],
};

// El comisionado ve el formulario correspondiente a su tipo de vinculación.
export function accesosDe(usuario) {
  const accesos = ACCESOS[usuario.rol] ?? [];
  if (usuario.rol !== 'comisionado') return accesos;
  const formularioAjeno = usuario.tipo === 'contratista' ? '/solicitar-comision' : '/agenda-contratista';
  const propios = accesos.filter(([, ruta]) => ruta !== formularioAjeno);
  return usuario.esCoordinador ? [...propios, ['Bandeja de revisión', '/revision']] : propios;
}
