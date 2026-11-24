import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { dashboardService } from '../../dashboard/services/dashboard.service';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { reportesService } from '../services/reportes.service';
import { ReportesPage } from './ReportesPage';

const abrir = () => render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <ReportesPage /> }])} />);

describe('Reportes', () => {
  beforeEach(() => {
    useSeleccionStore.setState({ seleccion: { tipo: 'TODAS' } });
    vi.spyOn(dashboardService, 'opciones').mockResolvedValue({
      areas: [{ id: 'a1', nombre: 'Servicio' }],
      puestos: [{ id: 'p1', nombre: 'Asesor', areaId: 'a1' }],
      cursos: [{ id: 'c1', titulo: 'Seguridad' }],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('el administrador ve 8 reportes; el comparativo es del superusuario', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    abrir();
    expect(await screen.findAllByRole('radio')).toHaveLength(8);
    expect(screen.queryByRole('radio', { name: /Comparativo/ })).not.toBeInTheDocument();
  });

  it('descarga el ejecutivo con el periodo y los filtros elegidos, y las sucursales de la barra superior', async () => {
    conSesion({ rol: 'SUPERUSUARIO' });
    useSeleccionStore.setState({ seleccion: { tipo: 'EMPRESA', id: 'e1', nombre: 'Grupo Centro' } });
    const descargar = vi.spyOn(reportesService, 'descargar').mockResolvedValue();
    abrir();
    expect(await screen.findAllByRole('radio')).toHaveLength(9);
    expect(screen.getByText('Grupo Centro')).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Servicio' });
    fireEvent.change(screen.getByLabelText('Área'), { target: { value: 'a1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    await waitFor(() =>
      expect(descargar).toHaveBeenCalledWith(
        'ejecutivo',
        expect.objectContaining({ empresaId: 'e1', areaId: 'a1', periodo: expect.objectContaining({ desde: expect.any(String) }) }),
        'pdf',
      ),
    );
  });

  it('cada reporte muestra solo sus filtros: pendientes no usa periodo y certificados permite incluir bajas', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    abrir();
    fireEvent.click(await screen.findByRole('radio', { name: /Cursos pendientes y vencidos/ }));
    expect(screen.queryByLabelText('Periodo')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Incluir empleados dados de baja', { exact: false })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /Certificados emitidos/ }));
    expect(screen.getByLabelText('Periodo')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Incluir empleados dados de baja/ })).toBeInTheDocument();
  });

  it('el historial pide elegir un empleado antes de descargar', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    vi.spyOn(reportesService, 'buscarEmpleados').mockResolvedValue([{ id: 'em1', numero: '101', nombre: 'Ana López', sucursal: 'Centro', activo: false }]);
    const descargar = vi.spyOn(reportesService, 'descargar').mockResolvedValue();
    abrir();
    fireEvent.click(await screen.findByRole('radio', { name: /Historial de un empleado/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    expect(descargar).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Buscar empleado'), { target: { value: 'Ana' } });
    fireEvent.click(await screen.findByRole('button', { name: /Ana López/ }));
    expect(screen.getByText(/Dado de baja/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    await waitFor(() => expect(descargar).toHaveBeenCalledWith('historial-empleado', expect.objectContaining({ empleadoId: 'em1', periodo: undefined }), 'pdf'));
  });

  it('el mismo reporte se descarga en Excel', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    const descargar = vi.spyOn(reportesService, 'descargar').mockResolvedValue();
    abrir();
    fireEvent.click(await screen.findByRole('radio', { name: /Certificados emitidos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Descargar Excel' }));
    await waitFor(() => expect(descargar).toHaveBeenCalledWith('certificados', expect.objectContaining({ incluirBajas: false }), 'xlsx'));
  });

  it('un error de la api se muestra en el panel', async () => {
    conSesion({ rol: 'ADMIN', permisos: ['REPORTES_VER'] });
    vi.spyOn(reportesService, 'descargar').mockRejectedValue({ statusCode: 422, message: 'El reporte tiene más de 2,000 filas.' });
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar PDF' }));
    expect(await screen.findByText('El reporte tiene más de 2,000 filas.')).toBeInTheDocument();
  });
});
