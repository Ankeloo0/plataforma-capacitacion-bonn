import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { intentosService } from '../services/intentos.service';
import type { IntentoDelHistorial } from '../types/intentos.types';
import { HistorialEvaluaciones } from './HistorialEvaluaciones';

const intento = (datos: Partial<IntentoDelHistorial> = {}): IntentoDelHistorial => ({
  id: 'i1',
  evaluacion: 'Repaso',
  tema: 'Bienvenida',
  curso: 'Seguridad',
  numero: 1,
  iniciadoEn: '2026-11-10T18:00:00Z',
  finalizadoEn: '2026-11-10T18:20:00Z',
  calificacion: 83.33,
  aprobado: true,
  ...datos,
});
const pagina = (data: IntentoDelHistorial[], total = data.length) => ({ data, meta: { page: 1, limit: 10, total, totalPages: Math.ceil(total / 10) } });

describe('Historial de evaluaciones en la ficha del empleado', () => {
  afterEach(() => vi.restoreAllMocks());

  it('muestra cada intento con su calificación y su resultado', async () => {
    vi.spyOn(intentosService, 'historial').mockResolvedValue(
      pagina([
        intento({ id: 'i3', evaluacion: 'Final', tema: null, finalizadoEn: null, calificacion: null, aprobado: null }),
        intento({ id: 'i2', numero: 2 }),
        intento({ calificacion: 40, aprobado: false }),
      ]),
    );
    render(<HistorialEvaluaciones sabUsuarioId={501} />);

    const [, abierto, aprobado, reprobado] = await screen.findAllByRole('row');
    expect(within(abierto).getByText('Seguridad · Evaluación final')).toBeInTheDocument();
    expect(within(abierto).getByText('En curso')).toBeInTheDocument();
    expect(within(abierto).getByText('Sin calificar')).toBeInTheDocument();
    expect(within(aprobado).getByText('83.33')).toBeInTheDocument();
    expect(within(aprobado).getByText('Aprobado')).toBeInTheDocument();
    expect(within(reprobado).getByText('Seguridad · Bienvenida')).toBeInTheDocument();
    expect(within(reprobado).getByText('Reprobado')).toBeInTheDocument();
  });

  it('pide la página siguiente', async () => {
    const pedir = vi.spyOn(intentosService, 'historial').mockResolvedValue(pagina([intento()], 12));
    render(<HistorialEvaluaciones sabUsuarioId={501} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Página siguiente' }));
    await waitFor(() => expect(pedir).toHaveBeenLastCalledWith(501, 2, 10));
  });

  it('sin intentos lo dice; si falla, deja reintentar', async () => {
    const pedir = vi.spyOn(intentosService, 'historial').mockRejectedValueOnce({ statusCode: 500, message: 'Ocurrió un error.' }).mockResolvedValue(pagina([]));
    render(<HistorialEvaluaciones sabUsuarioId={501} />);
    expect(await screen.findByText('Ocurrió un error.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Todavía no presenta evaluaciones.')).toBeInTheDocument();
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});
