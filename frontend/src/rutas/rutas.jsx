// Las rutas de Sprint 4 se agregan sin reemplazar las páginas administrativas.
import PaginaPerfil from '../paginas/perfil/PaginaPerfil';
import PaginaRevision from '../paginas/agendas/PaginaRevision';
import PaginaAgendaContratista from '../paginas/agendas/PaginaAgendaContratista';
import PaginaBorradores from '../paginas/agendas/PaginaBorradores';
import PaginaAgendaFuncionario from '../paginas/agendas/PaginaAgendaFuncionario';
import { Navigate,Route,Routes } from 'react-router-dom';
import LayoutApp from '../componentes/diseno/LayoutApp';
import LayoutPublico from '../componentes/diseno/LayoutPublico';
import RutaProtegida from './RutaProtegida';
import PaginaIngresar from '../paginas/ingresar/PaginaIngresar';
import PaginaInicio from '../paginas/inicio/PaginaInicio';
import PaginaAgendasMasivas from '../paginas/agendas/PaginaAgendasMasivas';
import PaginaDetalle from '../paginas/agendas/PaginaDetalle';
import PaginaNotificaciones from '../paginas/notificaciones/PaginaNotificaciones';
import PaginaLegalizaciones from '../paginas/legalizaciones/PaginaLegalizaciones';
import PaginaParametros from '../paginas/parametros/PaginaParametros';
import PaginaEstado from '../paginas/estado/PaginaEstado';
import { CATALOGOS } from '../config/catalogos';
export default function Rutas() {
  return <Routes>
    <Route element={<LayoutPublico/>}>
      <Route path="/ingresar" element={<PaginaIngresar/>}/>
      <Route path="/sin-permiso" element={<PaginaEstado tipo="403"/>}/>
      <Route path="*" element={<PaginaEstado tipo="404"/>}/>
    </Route>
    <Route path="/" element={<Navigate to="/inicio" replace/>}/>
    <Route element={<RutaProtegida/>}>
      <Route element={<LayoutApp/>}>
        <Route path="/inicio" element={<PaginaInicio/>}/>
        <Route path="/mi-perfil" element={<PaginaPerfil/>}/>
        <Route path="/notificaciones" element={<PaginaNotificaciones/>}/>
        <Route path="/agendas/:id/detalle" element={<PaginaDetalle/>}/>
        <Route element={<RutaProtegida roles={['comisionado']}/>}>
          <Route element={<RutaProtegida tipo="funcionario"/>}>
          <Route path="/solicitar-comision" element={<PaginaAgendaFuncionario key="nueva"/>}/>
          <Route path="/agendas/funcionario/:id" element={<PaginaAgendaFuncionario/>}/>
          </Route>
          <Route element={<RutaProtegida tipo="contratista"/>}>
          <Route path="/agenda-contratista" element={<PaginaAgendaContratista key="nueva"/>}/>
          <Route path="/agendas/contratista/:id" element={<PaginaAgendaContratista/>}/>
          </Route>
          <Route path="/mi-agenda" element={<PaginaBorradores/>}/>
          <Route path="/mis-legalizaciones" element={<PaginaLegalizaciones/>}/>
        </Route>
        <Route element={<RutaProtegida roles={['supervisor','viaticos','subdirector']} coordinacion/>}>
          <Route path="/revision" element={<PaginaRevision/>}/>
        </Route>
        <Route element={<RutaProtegida roles={['supervisor']}/>}>
          <Route path="/agenda-equipo" element={<PaginaAgendasMasivas/>}/>
        </Route>
        <Route element={<RutaProtegida roles={['administrador']}/>}>
          {Object.keys(CATALOGOS).map(resource=><Route key={resource} path={`/parametros/${resource}`} element={<PaginaParametros key={resource} recurso={resource}/>}/>) }
        </Route>
      </Route>
    </Route>
  </Routes>;
}
