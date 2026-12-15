import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configuracionAsistenteService as servicio } from '../services/configuracion-asistente.service';
import type { ConfiguracionAsistente } from '../types/asistente.types';
import { ConfiguracionAsistentePage } from './ConfiguracionAsistentePage';

const guardada: ConfiguracionAsistente = {
  activo: true,
  proveedor: 'GROQ',
  urlBase: null,
  modelo: 'openai/gpt-oss-120b',
  claveUltimos4: '1a2b',
  claveIlegible: false,
  temperatura: 0.2,
  maxTokensRespuesta: 1024,
  instruccionesSistema: null,
  actualizadoEn: '2026-12-15T18:00:00.000Z',
};

async function abrir(configuracion: Partial<ConfiguracionAsistente> = {}) {
  vi.spyOn(servicio, 'obtener').mockResolvedValue({ ...guardada, ...configuracion });
  render(<ConfiguracionAsistentePage />);
  await screen.findByRole('switch', { name: /Asistente encendido/ });
}

const clave = () => screen.getByLabelText(/Clave de API/);
const pulsar = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }));

describe('ConfiguracionAsistentePage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('la primera vez propone Groq, apagado y con la clave obligatoria', async () => {
    await abrir({ activo: false, proveedor: null, modelo: null, claveUltimos4: null, actualizadoEn: null });
    expect(screen.getByRole('switch')).not.toBeChecked();
    expect(screen.getByLabelText(/Proveedor/)).toHaveValue('GROQ');
    expect(screen.getByLabelText(/Modelo/)).toHaveValue('openai/gpt-oss-120b');
    expect(clave()).toBeRequired();
  });

  it('muestra solo el final de la clave y, vacía, la conserva al guardar', async () => {
    await abrir();
    const guardar = vi.spyOn(servicio, 'guardar').mockResolvedValue({ ...guardada, activo: false });
    expect(clave()).toHaveValue('');
    expect(screen.getByText(/••••••••1a2b/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch'));
    pulsar('Guardar');
    await waitFor(() =>
      expect(guardar).toHaveBeenCalledWith({
        activo: false,
        proveedor: 'GROQ',
        urlBase: null,
        modelo: 'openai/gpt-oss-120b',
        apiKey: null,
        temperatura: 0.2,
        maxTokensRespuesta: 1024,
        instruccionesSistema: null,
      }),
    );
  });

  it('al cambiar de proveedor o de dirección pide la clave otra vez; el modelo local no la usa', async () => {
    await abrir();
    fireEvent.change(screen.getByLabelText(/Dirección del servidor/), { target: { value: 'https://otro.com/v1' } });
    expect(clave()).toBeRequired();
    fireEvent.change(screen.getByLabelText(/Proveedor/), { target: { value: 'OPENAI' } });
    expect(clave()).toBeRequired();
    expect(screen.getByLabelText(/Dirección del servidor/)).toHaveValue('');
    fireEvent.change(screen.getByLabelText(/Proveedor/), { target: { value: 'OLLAMA' } });
    expect(screen.queryByLabelText(/Clave de API/)).not.toBeInTheDocument();
  });

  it('prueba la conexión sin guardar, muestra el resultado y lo quita si cambian los datos', async () => {
    await abrir();
    const guardar = vi.spyOn(servicio, 'guardar');
    const probar = vi.spyOn(servicio, 'probar').mockResolvedValue({ exito: true, mensaje: 'Conexión correcta.' });
    fireEvent.change(clave(), { target: { value: 'gsk_nueva' } });
    pulsar('Probar conexión');
    expect(await screen.findByText('Conexión correcta.')).toBeInTheDocument();
    expect(probar).toHaveBeenCalledWith({ proveedor: 'GROQ', urlBase: null, modelo: 'openai/gpt-oss-120b', apiKey: 'gsk_nueva' });
    expect(guardar).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Modelo/), { target: { value: 'otro' } });
    expect(screen.queryByText('Conexión correcta.')).not.toBeInTheDocument();
  });

  it('el error de clave requerida va en su campo', async () => {
    await abrir({ claveUltimos4: null });
    vi.spyOn(servicio, 'guardar').mockRejectedValue({ statusCode: 422, code: 'ASISTENTE_CLAVE_REQUERIDA', message: 'Escribe la clave de API.' });
    pulsar('Guardar');
    expect(await screen.findByText('Escribe la clave de API.')).toBeInTheDocument();
    expect(clave()).toHaveAttribute('aria-invalid', 'true');
  });

  it('avisa si la clave guardada ya no se puede leer', async () => {
    await abrir({ claveIlegible: true });
    expect(screen.getByRole('alert')).toHaveTextContent(/ya no se puede leer/);
    expect(clave()).toBeRequired();
  });
});
