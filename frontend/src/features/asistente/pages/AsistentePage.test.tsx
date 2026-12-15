import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { asistenteService as servicio } from '../services/asistente.service';
import type { Conversacion, ConversacionDetalle } from '../types/asistente.types';
import { AsistentePage } from './AsistentePage';

const detalle = (id: string, ...textos: string[]): ConversacionDetalle => ({
  id,
  titulo: textos[0],
  actualizadoEn: '2026-12-15T18:00:00.000Z',
  mensajes: textos.map((contenido, i) => ({ id: `${id}-${i}`, autor: i % 2 ? 'ASISTENTE' : 'USUARIO', contenido, creadoEn: '2026-12-15T18:00:00.000Z' })),
});

function abrir(ruta = '/asistente', conversaciones: Conversacion[] = []) {
  vi.spyOn(servicio, 'listar').mockResolvedValue({ data: conversaciones, meta: { page: 1, limit: 20, total: conversaciones.length, totalPages: 1 } });
  const router = createMemoryRouter(
    [
      { path: '/asistente', element: <AsistentePage /> },
      { path: '/panel', element: <p>Inicio</p> },
    ],
    { initialEntries: [ruta] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const campo = () => screen.getByLabelText('Tu pregunta');
const escribir = (texto: string) => fireEvent.change(campo(), { target: { value: texto } });
const chat = () => within(screen.getByRole('log'));

describe('AsistentePage', () => {
  beforeEach(() => conSesion({ rol: 'EMPLEADO' }));
  afterEach(() => vi.restoreAllMocks());

  it('pregunta con Enter, muestra la espera y después la respuesta', async () => {
    let responder!: (c: ConversacionDetalle) => void;
    const preguntar = vi.spyOn(servicio, 'preguntar').mockReturnValue(new Promise((r) => (responder = r)));
    const obtener = vi.spyOn(servicio, 'obtener');
    const router = abrir();
    campo().focus();
    escribir('¿Cada cuánto?');
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(chat().getByText('¿Cada cuánto?')).toBeInTheDocument();
    expect(chat().getByText('Buscando en tus cursos…')).toBeInTheDocument();
    expect(preguntar).toHaveBeenCalledWith(null, '¿Cada cuánto?');

    responder(detalle('c1', '¿Cada cuánto?', 'Cada **dos** años <b>x</b>'));
    expect((await chat().findByText('dos')).tagName).toBe('STRONG');
    expect(chat().getByText(/<b>x<\/b>/)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?c=c1');
    expect(obtener).not.toHaveBeenCalled();
    expect(campo()).toHaveFocus();

    escribir('¿Y quién?');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(preguntar).toHaveBeenLastCalledWith('c1', '¿Y quién?');
  });

  it('Shift+Enter no envía y una pregunta vacía tampoco', () => {
    const preguntar = vi.spyOn(servicio, 'preguntar');
    abrir();
    fireEvent.keyDown(campo(), { key: 'Enter' });
    escribir('hola');
    fireEvent.keyDown(campo(), { key: 'Enter', shiftKey: true });
    expect(preguntar).not.toHaveBeenCalled();
  });

  it('si falla, muestra el motivo y regresa la pregunta al campo', async () => {
    vi.spyOn(servicio, 'preguntar').mockRejectedValue({ statusCode: 503, message: 'El asistente está ocupado, intenta en un minuto.' });
    abrir();
    escribir('hola');
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(await screen.findByText(/está ocupado/)).toBeInTheDocument();
    expect(campo()).toHaveValue('hola');
  });

  it('abre una conversación anterior y empieza otra nueva', async () => {
    vi.spyOn(servicio, 'obtener').mockResolvedValue(detalle('c1', 'Pregunta vieja', 'Respuesta vieja'));
    const router = abrir('/asistente', [{ id: 'c1', titulo: 'Pregunta vieja', actualizadoEn: '2026-12-15T18:00:00.000Z' }]);
    fireEvent.click(await screen.findByRole('link', { name: /Pregunta vieja/ }));
    expect(await screen.findByText('Respuesta vieja')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pregunta vieja/ })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Nueva conversación' }));
    await waitFor(() => expect(screen.queryByText('Respuesta vieja')).not.toBeInTheDocument());
    expect(router.state.location.search).toBe('');
  });

  it('una respuesta que llega después de cambiar de conversación no regresa a la persona', async () => {
    let responder!: (c: ConversacionDetalle) => void;
    vi.spyOn(servicio, 'preguntar').mockReturnValue(new Promise((r) => (responder = r)));
    const router = abrir();
    escribir('hola');
    fireEvent.keyDown(campo(), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Nueva conversación' }));
    responder(detalle('c9', 'hola', 'Tarde'));
    await waitFor(() => expect(servicio.listar).toHaveBeenCalledTimes(2));
    expect(screen.getByText('¿Qué quieres repasar?')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('el administrador sin "Usar el asistente" vuelve a su inicio', () => {
    conSesion({ rol: 'ADMIN' });
    abrir();
    expect(screen.getByText('Inicio')).toBeInTheDocument();
  });
});
