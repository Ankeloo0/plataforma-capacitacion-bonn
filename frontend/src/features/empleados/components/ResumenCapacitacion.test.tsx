import { render, screen } from '@testing-library/react';
import { empleadosService } from '../services/empleados.service';
import type { ResumenEmpleado } from '../../aprendizaje/types/aprendizaje.types';
import { ResumenCapacitacion } from './ResumenCapacitacion';

const resumen = (datos: Partial<ResumenEmpleado> = {}): ResumenEmpleado => ({
  obligatorios: 4,
  obligatoriosPendientes: 1,
  proximoVencimiento: { fecha: '2026-11-20', vencido: false },
  asignados: 6,
  sinIniciar: 1,
  enProceso: 2,
  vencidos: 0,
  completados: 3,
  porVencer: 2,
  certificados: 3,
  horas: 7.5,
  ...datos,
});

describe('Resumen de capacitación en la ficha del empleado', () => {
  afterEach(() => vi.restoreAllMocks());

  it('muestra sus obligatorios, sus cursos por estado y sus certificados', async () => {
    const pedir = vi.spyOn(empleadosService, 'resumen').mockResolvedValue(resumen());
    render(<ResumenCapacitacion sabUsuarioId={501} />);

    expect(await screen.findByText('3 de 4')).toBeInTheDocument();
    expect(screen.getByText('El próximo vence el 20 nov 2026')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Obligatorios completados/ })).toBeInTheDocument();
    expect(screen.getByText('Certificados').nextSibling).toHaveTextContent('3');
    expect(screen.getByText('Horas').nextSibling).toHaveTextContent('7.5 h');
    expect(pedir).toHaveBeenCalledWith(501);
  });

  it('sin cursos lo dice en lugar de mostrar ceros', async () => {
    vi.spyOn(empleadosService, 'resumen').mockResolvedValue(resumen({ obligatorios: 0, obligatoriosPendientes: 0, proximoVencimiento: null, asignados: 0, completados: 0, sinIniciar: 0, enProceso: 0, certificados: 0, horas: 0 }));
    render(<ResumenCapacitacion sabUsuarioId={501} />);
    expect(await screen.findByText('Todavía no recibe cursos.')).toBeInTheDocument();
  });
});
