import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { certificadosService } from '../services/certificados.service';
import type { Certificado } from '../types/certificados.types';
import { CertificadosPage } from './CertificadosPage';
import { MisCertificadosPage } from './MisCertificadosPage';

const certificado = (datos: Partial<Certificado> = {}): Certificado => ({
  id: 'ce1',
  folio: 'GB-2026-000123',
  emitidoEn: '2026-09-30T18:00:00Z',
  empleado: 'Ana López Martínez',
  empresa: 'Grupo Bonn',
  sucursal: 'Volkswagen Bonn Oaxaca',
  marca: 'Volkswagen',
  curso: 'Atención al cliente',
  duracionHoras: 3.5,
  calificacion: 90,
  ...datos,
});

const abrir = (elemento: React.ReactNode, ruta = '/') => render(<RouterProvider router={createMemoryRouter([{ path: '/', element: elemento }], { initialEntries: [ruta] })} />);
const pagina = (data: Certificado[]) => ({ data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } });

describe('Certificados', () => {
  afterEach(() => vi.restoreAllMocks());

  it('el empleado ve sus certificados con su folio y los descarga', async () => {
    vi.spyOn(certificadosService, 'misCertificados').mockResolvedValue([certificado()]);
    abrir(<MisCertificadosPage />);
    expect(await screen.findByRole('heading', { name: 'Atención al cliente' })).toBeInTheDocument();
    expect(screen.getByText(/Folio GB-2026-000123/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descargar certificado de Atención al cliente' })).toHaveAttribute('href', '/api/v1/certificados/ce1/pdf');
  });

  it('sin certificados, explica cómo se obtienen', async () => {
    vi.spyOn(certificadosService, 'misCertificados').mockResolvedValue([]);
    abrir(<MisCertificadosPage />);
    expect(await screen.findByText('Aún no tienes certificados')).toBeInTheDocument();
  });

  it('el administrador busca por folio desde la URL y ve quién lo obtuvo', async () => {
    const listar = vi.spyOn(certificadosService, 'listar').mockResolvedValue(pagina([certificado()]));
    abrir(<CertificadosPage />, '/?search=GB-2026');
    await waitFor(() => expect(listar).toHaveBeenCalledWith(expect.objectContaining({ search: 'GB-2026', page: 1 }), {}));
    expect(await screen.findByText('GB-2026-000123')).toBeInTheDocument();
    expect(screen.getByText('Ana López Martínez')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descargar certificado GB-2026-000123' })).toBeInTheDocument();
  });

  it('una búsqueda sin resultados deja limpiarla', async () => {
    vi.spyOn(certificadosService, 'listar').mockResolvedValue(pagina([]));
    abrir(<CertificadosPage />, '/?search=ZZ');
    expect(await screen.findByText('Ningún certificado coincide con la búsqueda')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Limpiar búsqueda' })).toBeInTheDocument();
  });
});
