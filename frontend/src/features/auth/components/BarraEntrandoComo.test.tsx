import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion, perfil } from '../../../test/sesion';
import { authService } from '../services/auth.service';
import { useAuthStore } from '../stores/auth.store';
import { BarraEntrandoComo } from './BarraEntrandoComo';

describe('BarraEntrandoComo', () => {
  afterEach(() => vi.restoreAllMocks());

  it('dice como quién se está viendo la plataforma y vuelve a la cuenta propia', async () => {
    conSesion({ rol: 'EMPLEADO', nombres: 'Ana', apellidoPaterno: 'Ruiz', entradoPor: { id: 's1', nombre: 'Superusuario' } });
    const volver = vi.spyOn(authService, 'volver').mockResolvedValue(perfil({ rol: 'SUPERUSUARIO' }));
    const router = createMemoryRouter(
      [
        { path: '/', element: <BarraEntrandoComo /> },
        { path: '/empleados', element: <p>Listado de empleados</p> },
      ],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText('Ana Ruiz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Volver a mi cuenta' }));

    expect(await screen.findByText('Listado de empleados')).toBeInTheDocument();
    expect(volver).toHaveBeenCalled();
    await waitFor(() => expect(useAuthStore.getState().usuario?.rol).toBe('SUPERUSUARIO'));
  });
});
