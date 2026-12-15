import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AdministradorPage } from '../features/administradores/pages/AdministradorPage';
import { AsistentePage } from '../features/asistente/pages/AsistentePage';
import { ConfiguracionAsistentePage } from '../features/asistente/pages/ConfiguracionAsistentePage';
import { MiCursoPage } from '../features/aprendizaje/pages/MiCursoPage';
import { AdministradoresPage } from '../features/administradores/pages/AdministradoresPage';
import { CambiarPasswordPage } from '../features/auth/pages/CambiarPasswordPage';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { EmpresaDetallePage } from '../features/empresas/pages/EmpresaDetallePage';
import { EmpresasPage } from '../features/empresas/pages/EmpresasPage';
import { CatalogoPage } from '../features/catalogo/pages/CatalogoPage';
import { CursosPage } from '../features/cursos/pages/CursosPage';
import { EditorCursoPage } from '../features/cursos/pages/EditorCursoPage';
import { VistaPreviaCursoPage } from '../features/cursos/pages/VistaPreviaCursoPage';
import { CertificadosPage } from '../features/certificados/pages/CertificadosPage';
import { MisCertificadosPage } from '../features/certificados/pages/MisCertificadosPage';
import { EditorEvaluacionPage } from '../features/evaluaciones/pages/EditorEvaluacionPage';
import { PresentarEvaluacionPage } from '../features/evaluaciones/pages/PresentarEvaluacionPage';
import { EmpleadoPage } from '../features/empleados/pages/EmpleadoPage';
import { EmpleadosPage } from '../features/empleados/pages/EmpleadosPage';
import { InicioEmpleadoPage } from '../features/inicio/pages/InicioEmpleadoPage';
import { MarcasPage } from '../features/marcas/pages/MarcasPage';
import { AvisosPage } from '../features/notificaciones/pages/AvisosPage';
import { PerfilPage } from '../features/perfil/pages/PerfilPage';
import { ReportesPage } from '../features/reportes/pages/ReportesPage';
import { EmpleadoLayout } from '../layouts/EmpleadoLayout';
import { PanelLayout } from '../layouts/PanelLayout';
import { LayoutSegunRol } from './LayoutSegunRol';
import { ProtectedRoute } from './ProtectedRoute';
import { PublicOnlyRoute } from './PublicOnlyRoute';
import { RoleRoute } from './RoleRoute';
import { InicioPanel } from './InicioPanel';

// Rutas de la aplicacion
const rutas: RouteObject[] = [
  { element: <PublicOnlyRoute />, children: [{ path: '/login', element: <LoginPage /> }] },
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/cambiar-password', element: <CambiarPasswordPage /> },
      { element: <LayoutSegunRol />, children: [{ path: '/perfil', element: <PerfilPage /> }] },
      {
        //el superusuario lo configura, no lo usa; el permiso del administrador lo revisa la pagina
        element: <RoleRoute roles={['ADMIN', 'INSTRUCTOR', 'EMPLEADO']} />,
        children: [{ element: <LayoutSegunRol />, children: [{ path: '/asistente', element: <AsistentePage /> }] }],
      },
      {
        //el superusuario no recibe avisos
        element: <RoleRoute roles={['ADMIN', 'INSTRUCTOR', 'EMPLEADO']} />,
        children: [{ element: <LayoutSegunRol />, children: [{ path: '/avisos', element: <AvisosPage /> }] }],
      },
      {
        element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} />,
        children: [
          {
            element: <PanelLayout />,
            children: [
              {
                element: <RoleRoute roles={['SUPERUSUARIO']} />,
                children: [
                  { path: '/empresas', element: <EmpresasPage /> },
                  { path: '/empresas/:id', element: <EmpresaDetallePage /> },
                  { path: '/administradores', element: <AdministradoresPage /> },
                  { path: '/administradores/:id', element: <AdministradorPage /> },
                  { path: '/configuracion/asistente', element: <ConfiguracionAsistentePage /> },
                ],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN']} permisos={['MARCAS_GESTIONAR']} />,
                children: [{ path: '/marcas', element: <MarcasPage /> }],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN']} permisos={['CATALOGO_GESTIONAR']} />,
                children: [{ path: '/catalogo', element: <CatalogoPage /> }],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} permisos={['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR']} />,
                children: [
                  { path: '/cursos', element: <CursosPage /> },
                  { path: '/cursos/:id/editar', element: <EditorCursoPage /> },
                  { path: '/cursos/:id/evaluaciones/:evaluacionId', element: <EditorEvaluacionPage /> },
                ],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} permisos={['CERTIFICADOS_VER']} />,
                children: [{ path: '/certificados', element: <CertificadosPage /> }],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} permisos={['EMPLEADOS_VER']} />,
                children: [
                  { path: '/empleados', element: <EmpleadosPage /> },
                  { path: '/empleados/:id', element: <EmpleadoPage /> },
                ],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} permisos={['REPORTES_VER']} />,
                children: [{ path: '/reportes', element: <ReportesPage /> }],
              },
              {
                element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} />,
                //el dashboard, o el inicio del administrador sin "Ver reportes"
                children: [{ path: '/panel', element: <InicioPanel /> }],
              },
            ],
          },
          {
            //fuera del panel: el curso ocupa toda la pantalla, sin barra lateral
            element: <RoleRoute roles={['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR']} permisos={['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR']} />,
            children: [{ path: '/cursos/:id/vista-previa', element: <VistaPreviaCursoPage /> }],
          },
        ],
      },
      {
        element: <RoleRoute roles={['EMPLEADO']} />,
        children: [
          {
            element: <EmpleadoLayout />,
            children: [
              { path: '/', element: <InicioEmpleadoPage /> },
              { path: '/mis-certificados', element: <MisCertificadosPage /> },
            ],
          },
          //fuera del layout: el curso ocupa toda la pantalla
          { path: '/mis-cursos/:id', element: <MiCursoPage /> },
          { path: '/evaluaciones/:id', element: <PresentarEvaluacionPage /> },
        ],
      },
    ],
  },
];

//catalogo de componentes: solo en desarrollo, cargado de forma diferida para que no llegue a produccion
if (import.meta.env.DEV) {
  rutas.push({
    path: '/componentes',
    lazy: async () => ({ Component: (await import('../features/sistema/pages/ComponentesPage')).ComponentesPage }),
  });
}

rutas.push({ path: '*', element: <Navigate to="/" replace /> });

export const router = createBrowserRouter(rutas);
