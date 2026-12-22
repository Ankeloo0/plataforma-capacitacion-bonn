import { render, screen } from '@testing-library/react';
import { certificadosService } from '../services/certificados.service';
import type { Certificado } from '../types/certificados.types';
import { CertificadosEmpleado } from './CertificadosEmpleado';

const certificado: Certificado = {
  id: 'c1',
  folio: 'GB-2026-000001',
  emitidoEn: '2026-11-10T18:00:00Z',
  empleado: 'Ana Ruiz',
  empresa: 'Grupo Bonn',
  sucursal: 'VW Bonn Oaxaca',
  marca: 'Volkswagen',
  curso: 'Seguridad',
  duracionHoras: 2,
  calificacion: 90,
};
const pagina = (data: Certificado[]) => ({ data, meta: { page: 1, limit: 10, total: data.length, totalPages: 1 } });

describe('Certificados en la ficha del empleado', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lista los de ese empleado y los descarga', async () => {
    const pedir = vi.spyOn(certificadosService, 'listar').mockResolvedValue(pagina([certificado]));
    render(<CertificadosEmpleado sabUsuarioId={501} />);

    expect(await screen.findByText('GB-2026-000001')).toBeInTheDocument();
    expect(screen.getByText('Seguridad')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descargar certificado GB-2026-000001' })).toHaveAttribute('href', '/api/v1/certificados/c1/pdf');
    expect(pedir).toHaveBeenCalledWith({ page: 1, limit: 10, search: '', sabUsuarioId: 501 });
  });

  it('sin certificados lo dice', async () => {
    vi.spyOn(certificadosService, 'listar').mockResolvedValue(pagina([]));
    render(<CertificadosEmpleado sabUsuarioId={501} />);
    expect(await screen.findByText('Todavía no tiene certificados.')).toBeInTheDocument();
  });
});
