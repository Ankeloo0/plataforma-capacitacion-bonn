import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { intentosService } from '../services/intentos.service';
import type { EvaluacionAgotada } from '../types/intentos.types';
import { IntentosAgotados } from './IntentosAgotados';

const agotada: EvaluacionAgotada = {
  evaluacionId: 'e1',
  titulo: 'Repaso',
  tema: 'Bienvenida',
  cursoId: 'c1',
  curso: 'Seguridad',
  usados: 2,
  ultimaCalificacion: 40,
};

describe('Intentos agotados en la ficha del empleado', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sin evaluaciones agotadas no muestra nada', async () => {
    const consulta = vi.spyOn(intentosService, 'agotadas').mockResolvedValue([]);
    const { container } = render(<IntentosAgotados sabUsuarioId={501} activo />);
    await waitFor(() => expect(consulta).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('otorga la cantidad elegida y vuelve a pedir la lista', async () => {
    const consulta = vi.spyOn(intentosService, 'agotadas').mockResolvedValueOnce([agotada]).mockResolvedValueOnce([]);
    const otorgar = vi.spyOn(intentosService, 'otorgar').mockResolvedValue();
    render(<IntentosAgotados sabUsuarioId={501} activo />);

    expect(await screen.findByText(/Seguridad · Bienvenida · 2 intentos usados · Última calificación: 40/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Otorgar intentos en Repaso' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Otorgar intentos', hidden: true });
    fireEvent.change(within(dialogo).getByLabelText('Cantidad de intentos'), { target: { value: '3' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Otorgar intentos', hidden: true }));

    await waitFor(() => expect(otorgar).toHaveBeenCalledWith('e1', 501, 3));
    await waitFor(() => expect(consulta).toHaveBeenCalledTimes(2));
  });

  it('una cantidad inválida no llega a la API; un error de la API se muestra en el diálogo', async () => {
    vi.spyOn(intentosService, 'agotadas').mockResolvedValue([agotada]);
    const otorgar = vi.spyOn(intentosService, 'otorgar').mockRejectedValue({ statusCode: 422, message: 'Este empleado todavía puede presentarla.' });
    render(<IntentosAgotados sabUsuarioId={501} activo />);
    fireEvent.click(await screen.findByRole('button', { name: 'Otorgar intentos en Repaso' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Otorgar intentos', hidden: true });
    const confirmar = within(dialogo).getByRole('button', { name: 'Otorgar intentos', hidden: true });

    fireEvent.change(within(dialogo).getByLabelText('Cantidad de intentos'), { target: { value: '11' } });
    fireEvent.click(confirmar);
    expect(await within(dialogo).findByText('Escribe un número entero del 1 al 10.')).toBeInTheDocument();
    expect(otorgar).not.toHaveBeenCalled();

    fireEvent.change(within(dialogo).getByLabelText('Cantidad de intentos'), { target: { value: '1' } });
    fireEvent.click(confirmar);
    expect(await within(dialogo).findByText('Este empleado todavía puede presentarla.')).toBeInTheDocument();
  });

  it('a un empleado de baja no se le otorgan', async () => {
    vi.spyOn(intentosService, 'agotadas').mockResolvedValue([agotada]);
    render(<IntentosAgotados sabUsuarioId={501} activo={false} />);
    expect(await screen.findByText('Repaso')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Otorgar intentos/ })).not.toBeInTheDocument();
  });
});
