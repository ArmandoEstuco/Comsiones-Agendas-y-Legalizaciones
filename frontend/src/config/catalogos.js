const estado={key:'activo',label:'Activo',type:'checkbox'};
const cargo={key:'cargo',label:'Cargo',maxLength:150};
export const CATALOGOS={
  municipios:{titulo:'Municipios',singular:'municipio',id:'id_municipio',descripcion:'Ciudades y municipios disponibles para los desplazamientos.',
    fields:[{key:'nombre',label:'Municipio',maxLength:100},{key:'departamento',label:'Departamento',maxLength:100},estado],
    columns:[['nombre','Municipio'],['departamento','Departamento'],['activo','Estado']]},
  transportes:{titulo:'Valores de transporte',singular:'valor de transporte',id:'id_valor_transporte',descripcion:'Registra valores autorizados en pesos colombianos. Incluye peajes y la unidad de liquidación.',
    fields:[{key:'id_municipio_origen',label:'Municipio de origen',type:'select',source:'municipios'},{key:'id_municipio',label:'Municipio de destino',type:'select',source:'municipios'},
      {key:'medio',label:'Medio o concepto',type:'select',options:[['terrestre','Terrestre'],['aereo','Aéreo'],['fluvial','Fluvial'],['peaje','Peaje']]},
      {key:'concepto',label:'Descripción del concepto',maxLength:150},{key:'valor',label:'Valor en COP',type:'number',min:0,step:'0.01'},
      {key:'unidad',label:'Unidad',type:'select',options:[['dia','Por día'],['desplazamiento','Por desplazamiento']]},estado],
    columns:[['municipio_origen','Origen'],['municipio','Destino'],['medio','Medio'],['concepto','Concepto'],['valor','Valor COP'],['unidad','Unidad'],['activo','Estado']]},
  supervisores:{titulo:'Supervisores',singular:'supervisor',id:'id_supervisor',descripcion:'Selecciona un usuario con rol Supervisor para parametrizar su cargo y estado.',userRole:'supervisor',
    fields:[{key:'documento_usuario',label:'Usuario supervisor',type:'select',source:'usuarios'},cargo,estado],
    columns:[['persona','Nombre'],['documento_usuario','Documento'],['correo','Correo'],['cargo','Cargo'],['activo','Estado']]},
  'ordenadores-gasto':{titulo:'Ordenador del gasto',singular:'ordenador del gasto',id:'id_ordenador',descripcion:'Solo puede existir uno vigente. Al activar un nuevo ordenador, el anterior queda inactivo.',userRole:'subdirector',
    fields:[{key:'documento_usuario',label:'Usuario subdirector',type:'select',source:'usuarios'},cargo,{key:'acto_administrativo',label:'Acto administrativo',maxLength:150},{key:'vigente_desde',label:'Vigente desde',type:'date'},estado],
    columns:[['persona','Nombre'],['cargo','Cargo'],['acto_administrativo','Acto administrativo'],['vigente_desde','Vigente desde'],['activo','Estado']]},
};
