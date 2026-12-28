import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { elegirOpcion } from '../../../test/selector';
import { TODAS, useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { dashboardService } from '../services/dashboard.service';
import type { FilaDesglose, ResumenDashboard } from '../types/dashboard.types';
import { DashboardPage } from './DashboardPage';

const resumen = (datos: Partial<ResumenDashboard> = {}): ResumenDashboard => ({
  periodo: { desde: '2026-11-01', hasta: '2026-11-09' },
  periodoAnterior: { desde: '2026-10-01', hasta: '2026-10-09' },
  contexto: { empleadosActivos: 134, cursosConAsignaciones: 12, areasConEmpleados: 5 },
  cumplimientoObligatorios: { parte: 82, total: 100 },
  vencidas: { asignaciones: 14, empleados: 9 },
  finalizacion: { parte: 120, total: 200 },
  estados: { sinIniciar: 50, enProceso: 30, completadas: 120, vencidas: 14 },
  certificados: { actual: 37, anterior: 25 },
  horas: { actual: 118, anterior: 122 },
  aprobacionPrimerIntento: { actual: { parte: 30, total: 40 }, anterior: { parte: 0, total: 0 } },
  diasParaCompletar: 12.5,
  ...datos,
});

//ids de SAB fijos por nombre, para revisar lo que se manda al bajar
const ID_GRUPO: Record<string, number> = { Ventas: 31, Servicio: 32, Vendedor: 41, Gerente: 42 };

const grupo = (nombre: string, parte: number, total: number): FilaDesglose => ({
  id: ID_GRUPO[nombre] ?? nombre.length,
  nombre,
  cumplimientoObligatorios: { parte, total },
  vencidas: total - parte,
  participacion: { parte: 1, total: 2 },
  certificados: parte,
  horas: parte * 2,
  aprobacionPrimerIntento: { parte: 1, total: 2 },
  promedioCalificacion: null,
  intentosCalificados: 0,
});

const paginado = <T,>(data: T[], total = data.length, page = 1, limit = 5) => ({ data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });

function simular(datos: { resumen?: ResumenDashboard; grupos?: FilaDesglose[] } = {}) {
  vi.spyOn(dashboardService, 'resumen').mockResolvedValue(datos.resumen ?? resumen());
  vi.spyOn(dashboardService, 'desglose').mockResolvedValue(datos.grupos ?? [grupo('Ventas', 1, 4), grupo('Servicio', 3, 4)]);
  vi.spyOn(dashboardService, 'tendencias').mockResolvedValue([
    { mes: '2026-10', certificados: 25, horas: 80 },
    { mes: '2026-11', certificados: 37, horas: 118 },
  ]);
  vi.spyOn(dashboardService, 'tiempos').mockResolvedValue([]);
  vi.spyOn(dashboardService, 'lista').mockImplementation(async (tipo) =>
    paginado(tipo === 'rezagados' ? [{ sabUsuarioId: 501, nombre: 'Ana Ruiz', puesto: 'Asesor', sucursal: 'Centro', vencidas: 2, sinIniciar: 1 }] : []),
  );
  return vi.spyOn(dashboardService, 'opciones').mockResolvedValue({
    areas: [{ id: 31, nombre: 'Servicio' }],
    puestos: [{ id: 41, nombre: 'Asesor', areaIds: [31] }],
    cursos: [{ id: 'c1', titulo: 'Seguridad' }],
  });
}

function abrir(ruta = '/') {
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <DashboardPage /> }], { initialEntries: [ruta] })} />);
}

describe('Dashboard', () => {
  beforeEach(() => {
    conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
    useSeleccionStore.setState({ seleccion: TODAS });
  });
  afterEach(() => vi.restoreAllMocks());

  it('muestra la franja de KPIs: los de estado a hoy y los de flujo comparados con el periodo anterior', async () => {
    simular();
    abrir();
    expect(await screen.findByText('Toda la plataforma')).toBeInTheDocument();
    //la cifra del hero lleva el signo de porcentaje en otro tamano
    expect(await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === '82%')).toBeInTheDocument();
    expect(screen.getByText('82 de 100 asignaciones obligatorias')).toBeInTheDocument();
    expect(screen.getByText('9 empleados')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Actividad' }));
    //la diferencia va en una pildora y el periodo al lado: se lee como una sola frase
    const comparacion = (texto: string) => (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === texto;
    expect(screen.getByText(comparacion('+12 vs. 1–9 oct 2026'))).toBeInTheDocument();
    expect(screen.getByText(comparacion('−4 h vs. 1–9 oct 2026'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Cursos' }));
    expect(screen.getByText('Sin intentos en 1–9 oct 2026')).toBeInTheDocument();
    const contexto = screen.getByRole('list', { name: 'Contexto' });
    expect(within(contexto).getAllByRole('listitem').map((c) => c.textContent)).toEqual(['134 empleados activos', '12 cursos asignados', '5 áreas']);
  });

  it('tres pestañas por pregunta: el periodo solo aparece donde se usa y la pestaña vive en la URL', async () => {
    simular();
    abrir();
    expect(await screen.findByRole('tab', { name: 'Cumplimiento' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Asignaciones vencidas')).toBeInTheDocument();
    expect(screen.queryByLabelText('Periodo')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Actividad' }));
    expect(screen.getByRole('tab', { name: 'Actividad' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Periodo')).toBeInTheDocument();
    expect(screen.getByText(/1–9 nov 2026, comparado con 1–9 oct 2026\./)).toBeInTheDocument();
    expect(screen.queryByText('Asignaciones vencidas')).not.toBeInTheDocument();
  });

  it('las listas para actuar de cada pestaña llevan a la ficha si hay permiso', async () => {
    simular();
    abrir();
    const rezagados = await screen.findByRole('region', { name: 'Empleados rezagados' });
    expect(await within(rezagados).findByRole('link', { name: 'Ana Ruiz' })).toHaveAttribute('href', '/empleados/501');
    expect(within(rezagados).getByText('2 vencidas · 1 sin iniciar')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Cursos por vencer' })).getByText('Ningún curso vence en los próximos días.')).toBeInTheDocument();
    expect(dashboardService.lista).toHaveBeenCalledWith('mayor-avance', expect.anything(), expect.anything());
    expect(dashboardService.lista).not.toHaveBeenCalledWith('reprobacion', expect.anything(), expect.anything());

    fireEvent.click(screen.getByRole('tab', { name: 'Cursos' }));
    await waitFor(() => expect(dashboardService.lista).toHaveBeenCalledWith('reprobacion', expect.anything(), expect.anything()));
    expect(await screen.findByRole('region', { name: 'Contenidos más consultados' })).toBeInTheDocument();
  });

  it('cada gráfica se puede ver como tabla, con los grupos de menor a mayor cumplimiento', async () => {
    simular();
    abrir();
    const panel = await screen.findByRole('region', { name: 'Cumplimiento de obligatorios por empresa' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver como tabla' }));

    const filas = within(panel).getAllByRole('row').slice(1);
    expect(filas.map((f) => within(f).getAllByRole('cell').map((c) => c.textContent))).toEqual([
      ['Ventas', '25 %', '1 de 4 asignaciones obligatorias'],
      ['Servicio', '75 %', '3 de 4 asignaciones obligatorias'],
    ]);
    expect(within(panel).getByRole('button', { name: 'Ver gráfica' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('con más de 5 grupos el desglose se pagina: la gráfica y la tabla muestran la misma página', async () => {
    const nombres = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    simular({ grupos: nombres.map((n, i) => grupo(n, i, 10)) });
    abrir();
    const panel = await screen.findByRole('region', { name: 'Cumplimiento de obligatorios por empresa' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver como tabla' }));
    const primeros = () => within(panel).getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell')[0].textContent);
    expect(primeros()).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(within(panel).getByText('de 7 empresas')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Página 2' }));
    expect(primeros()).toEqual(['F', 'G']);
    fireEvent.change(within(panel).getByLabelText('Mostrando'), { target: { value: '10' } });
    expect(primeros()).toHaveLength(7);
  });

  it('las listas para actuar piden la página siguiente a la API y el lugar sigue contando', async () => {
    simular();
    const avance = (i: number) => ({ sabUsuarioId: 600 + i, nombre: `Persona ${i}`, puesto: 'Asesor', sucursal: 'Centro', avance: 90 - i, cursos: 1 });
    vi.mocked(dashboardService.lista).mockImplementation(async (tipo, _c, pagina) =>
      paginado(tipo === 'mayor-avance' ? (pagina.page === 1 ? [0, 1, 2, 3, 4] : [5]).map(avance) : [], tipo === 'mayor-avance' ? 6 : 0, pagina.page, pagina.limit),
    );
    abrir();
    const lista = await screen.findByRole('region', { name: 'Empleados con mayor avance' });
    expect(await within(lista).findByText('Persona 0')).toBeInTheDocument();
    fireEvent.click(within(lista).getByRole('button', { name: 'Página 2' }));
    expect(await within(lista).findByText('Persona 5')).toBeInTheDocument();
    expect(dashboardService.lista).toHaveBeenLastCalledWith('mayor-avance', expect.anything(), { page: 2, limit: 5 });
    expect(within(lista).getByText('6')).toBeInTheDocument();
  });

  it('sin asignaciones, explica que no hay datos en lugar de una gráfica vacía', async () => {
    simular({ resumen: resumen({ finalizacion: { parte: 0, total: 0 }, cumplimientoObligatorios: { parte: 0, total: 0 } }), grupos: [] });
    abrir();
    expect(await screen.findAllByText('Sin datos con estos filtros.')).toHaveLength(2);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('los filtros viven en la URL y el selector de la barra superior se manda a la API', async () => {
    simular();
    useSeleccionStore.setState({ seleccion: { tipo: 'EMPRESA', id: 1, nombre: 'Grupo Bonn' } });
    abrir('/?seccion=actividad&periodo=rango&desde=2026-03-01&hasta=2026-03-31&areaId=31');

    expect(await screen.findByText('Grupo Bonn')).toBeInTheDocument();
    await waitFor(() =>
      expect(dashboardService.resumen).toHaveBeenCalledWith(
        expect.objectContaining({ empresaId: 1, areaId: '31', periodo: { desde: '2026-03-01', hasta: '2026-03-31' } }),
      ),
    );
    expect(await screen.findByLabelText('Desde')).toHaveValue('2026-03-01');

    await elegirOpcion(screen.getByLabelText('Curso'), 'Seguridad');
    await waitFor(() => expect(dashboardService.resumen).toHaveBeenLastCalledWith(expect.objectContaining({ cursoId: 'c1', areaId: '31' })));
  });
  it('los cursos siguen al área y al puesto, y un curso que ya no corresponde se quita del filtro', async () => {
    const opciones = simular();
    opciones.mockImplementation(async (_sucursales, filtros = {}) => ({
      areas: [{ id: 31, nombre: 'Servicio' }],
      puestos: [{ id: 41, nombre: 'Asesor', areaIds: [31] }],
      cursos: filtros.areaId ? [{ id: 'c2', titulo: 'Recepción' }] : [{ id: 'c1', titulo: 'Seguridad' }, { id: 'c2', titulo: 'Recepción' }],
    }));
    abrir('/?cursoId=c1');
    await waitFor(() => expect(dashboardService.resumen).toHaveBeenCalledWith(expect.objectContaining({ cursoId: 'c1' })));

    await elegirOpcion(await screen.findByLabelText('Área'), 'Servicio');
    await waitFor(() => expect(opciones).toHaveBeenLastCalledWith(expect.anything(), { areaId: '31', puestoId: '' }));
    await waitFor(() => expect(dashboardService.resumen).toHaveBeenLastCalledWith(expect.objectContaining({ areaId: '31', cursoId: '' })));
    expect(screen.getByLabelText('Curso')).toHaveValue('Todos los cursos');
  });

  it('desglose: bajar un nivel cambia el selector de arriba y las migas permiten subir', async () => {
    simular();
    abrir();
    await waitFor(() => expect(dashboardService.desglose).toHaveBeenCalledWith('empresa', expect.anything()));
    const panel = await screen.findByRole('region', { name: 'Cumplimiento de obligatorios por empresa' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver como tabla' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver el detalle de Ventas' }));

    expect(useSeleccionStore.getState().seleccion).toEqual({ tipo: 'EMPRESA', id: 31, nombre: 'Ventas' });
    await waitFor(() => expect(dashboardService.desglose).toHaveBeenLastCalledWith('sucursal', expect.objectContaining({ empresaId: 31 })));
    const migas = screen.getByRole('navigation', { name: 'Nivel del desglose' });
    fireEvent.click(within(migas).getByRole('button', { name: 'Toda la plataforma' }));
    expect(useSeleccionStore.getState().seleccion).toEqual(TODAS);
  });

  it('con un solo grupo pasa al siguiente nivel, y el superusuario compara por marca', async () => {
    simular();
    vi.spyOn(dashboardService, 'desglose').mockImplementation(async (nivel) => (nivel === 'empresa' ? [grupo('Grupo Bonn', 1, 2)] : [grupo('Centro', 1, 2), grupo('Norte', 0, 2)]));
    abrir();
    expect(await screen.findByRole('region', { name: 'Cumplimiento de obligatorios por sucursal' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Por marca' }));
    await waitFor(() => expect(dashboardService.desglose).toHaveBeenCalledWith('marca', expect.anything()));
  });

  it('el comparativo ordena la tabla por cada columna', async () => {
    simular({ grupos: [grupo('Norte', 3, 4), grupo('Centro', 1, 4)] });
    abrir('/?seccion=comparativo');
    const tabla = await screen.findByRole('table', { name: 'Comparativo por empresa' });
    const nombres = () => within(tabla).getAllByRole('row').slice(1).map((f) => within(f).getAllByRole('cell')[0].textContent);
    expect(nombres()).toEqual(['Centro', 'Norte']);
    expect(within(tabla).getByRole('columnheader', { name: /Cumplimiento/ })).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(within(tabla).getByRole('button', { name: /Cumplimiento/ }));
    expect(nombres()).toEqual(['Norte', 'Centro']);
    expect(screen.getByLabelText('Periodo')).toBeInTheDocument();
  });

  it('si el desglose no carga lo dice y ofrece reintentar, en lugar de mostrar "sin datos"', async () => {
    simular();
    const desglose = vi.spyOn(dashboardService, 'desglose').mockRejectedValueOnce({ message: 'No se pudo conectar con el servidor.' });
    abrir('/?seccion=comparativo');
    expect(await screen.findByText('No se pudo conectar con el servidor.')).toBeInTheDocument();
    expect(screen.queryByText('Sin datos con estos filtros.')).not.toBeInTheDocument();

    desglose.mockResolvedValue([grupo('Norte', 3, 4), grupo('Centro', 1, 4)]);
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('table', { name: 'Comparativo por empresa' })).toBeInTheDocument();
  });

  it('si falla al bajar un nivel, el error no se tapa con las filas del nivel anterior', async () => {
    simular({ grupos: [grupo('Norte', 3, 4), grupo('Centro', 1, 4)] });
    abrir('/?seccion=comparativo');
    const tabla = await screen.findByRole('table', { name: 'Comparativo por empresa' });
    vi.mocked(dashboardService.desglose).mockRejectedValue({ message: 'No se pudo conectar con el servidor.' });
    fireEvent.click(within(tabla).getByRole('button', { name: 'Ver el detalle de Norte' }));

    expect(await screen.findByText('No se pudo conectar con el servidor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Comparativo por empresa' })).not.toBeInTheDocument();
  });

  it('el área de un solo grupo que se saltó queda elegida al elegir un puesto', async () => {
    useSeleccionStore.setState({ seleccion: { tipo: 'SUCURSAL', id: 11, nombre: 'Centro' } });
    simular();
    vi.spyOn(dashboardService, 'desglose').mockImplementation(async (nivel) => (nivel === 'area' ? [{ ...grupo('Servicio', 1, 2), id: 31 }] : [grupo('Vendedor', 1, 2), grupo('Gerente', 0, 2)]));
    abrir('/?seccion=comparativo');
    const tabla = await screen.findByRole('table', { name: 'Comparativo por puesto' });
    fireEvent.click(within(tabla).getByRole('button', { name: 'Ver el detalle de Vendedor' }));

    await waitFor(() => expect(dashboardService.resumen).toHaveBeenLastCalledWith(expect.objectContaining({ areaId: '31', puestoId: '41' })));
    const migas = screen.getByRole('navigation', { name: 'Nivel del desglose' });
    expect(within(migas).getByRole('button', { name: 'Servicio' })).toBeInTheDocument();
  });

  it('la pestaña de actividad no pide el desglose, que no muestra', async () => {
    simular();
    abrir('/?seccion=actividad');
    expect(await screen.findByText('Certificados por mes')).toBeInTheDocument();
    expect(dashboardService.desglose).not.toHaveBeenCalled();
  });
});
