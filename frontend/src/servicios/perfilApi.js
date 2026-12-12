import { api } from './api.js';
import { MODO_DEMO } from '../config/modo.js';

function fechaDeFormulario(fecha) {
  if (!fecha) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha;
  const parsed = new Date(fecha);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

export async function leerPerfil(signal) {
  const respuesta=await api('/perfil', { signal });
  if (MODO_DEMO) return respuesta;

  const perfil=respuesta.perfil;
  const esContratista=perfil.nombre_rol==='Comisionado contratista';
  let contrato=null;
  let obligacionesLista=[];
  if (esContratista) {
    const contratos=await api('/perfil/contratos', { signal });
    contrato=Array.isArray(contratos?.contratos) ? contratos.contratos[0]||null : null;
    if (contrato) {
      const obligaciones=await api(`/perfil/contratos/${contrato.id_contrato}/obligaciones`, { signal });
      obligacionesLista=Array.isArray(obligaciones?.obligaciones) ? obligaciones.obligaciones : [];
    }
  }
  return {
    nombre:perfil.nombres||'',
    apellidos:perfil.apellidos||'',
    telefono:perfil.telefono||'',
    correo:perfil.correo||'',
    tipo:perfil.nombre_rol==='Comisionado contratista'
      ? 'contratista'
      : ['Comisionado funcionario', 'Coordinador académico'].includes(perfil.nombre_rol)
        ? 'funcionario'
        : '',
    rol:perfil.nombre_rol||'',
    firma:perfil.firma_perfil||'',
    idContrato:contrato?.id_contrato,
    contrato:contrato ? {
      numero:contrato.numero_contrato||'',
      anio:String(contrato.anio||''),
      vencimiento:fechaDeFormulario(contrato.fecha_fin),
      objeto:contrato.objeto_contractual||'',
    } : null,
    supervisor:contrato?.supervisor||'',
    obligaciones:obligacionesLista.map(item=>({
      id:String(item.id_obligacion),
      texto:item.descripcion||'',
    })),
  };
}

export async function guardarPerfil(perfil, original) {
  if (MODO_DEMO) {
    return api('/perfil', { method:'PUT', body:JSON.stringify(perfil) });
  }

  const personales={};
  if (!original || perfil.nombre!==original.nombre) personales.nombres=perfil.nombre;
  if (!original || perfil.apellidos!==original.apellidos) personales.apellidos=perfil.apellidos;
  if (!original || perfil.telefono!==original.telefono) personales.telefono=perfil.telefono;
  if (!original || perfil.firma!==original.firma) personales.firma_perfil=perfil.firma||null;
  if (Object.keys(personales).length) {
    await api('/perfil', { method:'PATCH', body:JSON.stringify(personales) });
  }

  if (perfil.contrato) {
    let idContrato = perfil.idContrato;
    const contrato={};
    if (!original || perfil.contrato.numero!==original.contrato?.numero)
      contrato.numero_contrato=perfil.contrato.numero;
    if (!original || perfil.contrato.anio!==original.contrato?.anio)
      contrato.anio=Number(perfil.contrato.anio);
    if (!original || perfil.contrato.vencimiento!==original.contrato?.vencimiento)
      contrato.fecha_fin=perfil.contrato.vencimiento||null;
    if (!original || perfil.contrato.objeto!==original.contrato?.objeto)
      contrato.objeto_contractual=perfil.contrato.objeto||null;
    if (!idContrato) {
      const creado = await api('/perfil/contratos', { method:'POST', body:JSON.stringify(contrato) });
      idContrato = creado.id_contrato;
    } else if (Object.keys(contrato).length) {
      await api(`/perfil/contratos/${idContrato}`, {
        method:'PATCH', body:JSON.stringify(contrato),
      });
    }

    const obligaciones=perfil.obligaciones.map(item=>item.texto);
    const obligacionesIniciales=(original?.obligaciones||[]).map(item=>item.texto);
    if (!original || JSON.stringify(obligaciones)!==JSON.stringify(obligacionesIniciales)) {
      await api(`/perfil/contratos/${idContrato}/obligaciones`, {
        method:'PUT',
        body:JSON.stringify({obligaciones:perfil.obligaciones.map(item => ({
          descripcion: item.texto,
          ...(/^\d+$/.test(item.id) && { id_obligacion: Number(item.id) }),
        }))}),
      });
    }
  }

  return leerPerfil();
}

export const listarBorradores = () => api('/agendas/borradores');
export const listarMisAgendas = signal => api('/agendas/mis-agendas', { signal });
export const listarRevision = () => api('/agendas/revision');
export const revisarAgenda = (id, payload) => api(`/agendas/${id}/revision`, {
  method: 'POST',
  body: JSON.stringify(payload),
});
export const enviarAgenda = id => api(`/agendas/${id}/enviar`, { method: 'POST' });
export const guardarContratista = (agenda, id) => api(id ? '/agendas/' + id : '/agendas/contratista', {
  method: id ? 'PUT' : 'POST',
  body: JSON.stringify({ destinoId: agenda.destinoId, entidadDestino: agenda.entidadDestino,
    contactoDestino: agenda.contactoDestino, fechaInicio: agenda.fechaInicio, fechaFin: agenda.fechaFin,
    objetivo: agenda.objetivo, obligaciones: agenda.obligaciones, tipo: 'contratista',
    origenId: agenda.origenId, dias: agenda.dias, gastos: agenda.gastos }),
});
