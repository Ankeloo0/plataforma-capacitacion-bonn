import { ConfigService } from '@nestjs/config';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { DashboardService } from '../dashboard/dashboard.service.js';
import type { SabRepository } from '../sab/sab.repository.js';
import type { UsuariosService } from '../usuarios/usuarios.service.js';
import type { ReportePdfService } from './reporte-pdf.service.js';
import type { ReportesRepository } from './reportes.repository.js';
import type { ReporteExcelService } from './reporte-excel.service.js';
import { LIMITE_FILAS, nivelDelEjecutivo, ReportesService } from './reportes.service.js';

const LIMITE_FILAS_PDF = LIMITE_FILAS.pdf;

const config = { get: (_: string, porDefecto: unknown) => porDefecto } as unknown as ConfigService;
const superusuario = { id: 'su', rol: ROLES.SUPERUSUARIO, alcance: { sinLimite: true, sucursalIds: [] } } as unknown as UsuarioSesion;
const admin = { id: 'ad', rol: ROLES.ADMIN, alcance: { sinLimite: false, sucursalIds: [1] }, persona: { nombres: 'Ana' } } as unknown as UsuarioSesion;

//las bajas no llegan a los reportes que son a hoy
const ACTIVAS = [{ idUsuario: 1, activo: true }];

describe('ReportesService', () => {
  function crear(filas: number) {
    const pendientes = vi.fn().mockResolvedValue(Array.from({ length: filas }, () => ({ diasAtraso: null })));
    const repo = { pendientes } as unknown as ReportesRepository;
    const sab = { listarSucursales: () => Promise.resolve([]), buscarSucursales: () => Promise.resolve([]) } as unknown as SabRepository;
    const dashboard = {
      exigirSucursalEnAlcance: vi.fn(),
      periodo: () => ({ desde: '2026-11-01', hasta: '2026-11-30' }),
      personas: () => Promise.resolve([{ idUsuario: 1, activo: true }, { idUsuario: 2, activo: false }]),
    } as unknown as DashboardService;
    return { servicio: new ReportesService(repo, dashboard, sab, {} as UsuariosService, {} as ReportePdfService, {} as ReporteExcelService, config), pendientes };
  }

  it('un pdf de más de 2,000 filas se rechaza con 422 y pide una fila de más', async () => {
    const { servicio, pendientes } = crear(LIMITE_FILAS_PDF + 1);
    await expect(servicio.datos('pendientes', { formato: 'pdf' }, admin)).rejects.toMatchObject({
      status: 422,
      response: { code: 'REPORTE_DEMASIADO_GRANDE' },
    });
    expect(pendientes).toHaveBeenCalledWith(ACTIVAS, { formato: 'pdf' }, expect.any(String), LIMITE_FILAS_PDF + 1);
  });

  it('en excel el límite es de 20,000 filas y el pdf sugiere descargarlo en excel', async () => {
    const { servicio, pendientes } = crear(LIMITE_FILAS_PDF + 1);
    await expect(servicio.datos('pendientes', { formato: 'pdf' }, admin)).rejects.toMatchObject({
      response: { message: expect.stringContaining('Descárgalo en Excel') },
    });
    await servicio.datos('pendientes', { formato: 'xlsx' }, admin);
    expect(pendientes).toHaveBeenLastCalledWith(ACTIVAS, { formato: 'xlsx' }, expect.any(String), LIMITE_FILAS.xlsx + 1);
  });

  it('justo en el límite sí se genera', async () => {
    const { servicio } = crear(LIMITE_FILAS_PDF);
    const reporte = await servicio.datos('pendientes', { formato: 'pdf' }, admin);
    expect(reporte.secciones[0]).toMatchObject({ tipo: 'tabla' });
  });

  it('el comparativo es solo del superusuario', async () => {
    const { servicio } = crear(0);
    await expect(servicio.datos('comparativo', { formato: 'pdf' }, admin)).rejects.toMatchObject({ status: 403 });
  });

  it('el ejecutivo se desglosa por el nivel siguiente a lo elegido', () => {
    expect(nivelDelEjecutivo({}, superusuario)).toBe('empresa');
    expect(nivelDelEjecutivo({}, admin)).toBe('sucursal');
    expect(nivelDelEjecutivo({ marcaId: 1 }, superusuario)).toBe('sucursal');
    expect(nivelDelEjecutivo({ sucursalId: 1 }, admin)).toBe('area');
    expect(nivelDelEjecutivo({ sucursalId: 1, areaId: 1 }, admin)).toBe('puesto');
    expect(nivelDelEjecutivo({ areaId: 1, puestoId: 1 }, admin)).toBeNull();
  });
});
