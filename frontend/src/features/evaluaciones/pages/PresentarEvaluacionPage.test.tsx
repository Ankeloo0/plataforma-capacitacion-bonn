import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { intentosService } from '../services/intentos.service';
import type { Intento, MiEvaluacion, ResultadoIntento } from '../types/intentos.types';
import { PresentarEvaluacionPage } from './PresentarEvaluacionPage';

const evaluacion = (datos: Partial<MiEvaluacion> = {}): MiEvaluacion => ({
  id: 'e1',
  cursoId: 'c1',
  tituloCurso: 'Seguridad en el taller',
  temaId: 't1',
  titulo: 'Repaso del tema',
  instrucciones: 'Lee con calma.',
  tiempoLimiteMinutos: null,
  preguntas: 2,
  calificacionMinima: 80,
  estado: 'DISPONIBLE',
  intentosRestantes: 2,
  ultimaCalificacion: null,
  certificado: null,
  ...datos,
});

const intento = (datos: Partial<Intento> = {}): Intento => ({
  id: 'i1',
  evaluacionId: 'e1',
  cursoId: 'c1',
  titulo: 'Repaso del tema',
  numero: 1,
  segundosRestantes: null,
  resultado: null,
  preguntas: [
    { id: 'p1', tipo: 'UNICA', enunciado: '¿Qué se revisa primero?', opciones: [{ id: 'o1', texto: 'Aceite' }, { id: 'o2', texto: 'Frenos' }], marcadas: [] },
    { id: 'p2', tipo: 'MULTIPLE', enunciado: '¿Qué documentos pides?', opciones: [{ id: 'o3', texto: 'Tarjeta' }, { id: 'o4', texto: 'Póliza' }], marcadas: [] },
  ],
  ...datos,
});

const resultado = (datos: Partial<ResultadoIntento> = {}): ResultadoIntento => ({
  calificacion: 50,
  aprobado: false,
  calificacionMinima: 80,
  intentosRestantes: 1,
  esFinal: false,
  cursoId: 'c1',
  certificado: null,
  ...datos,
});

function abrir(modoEstricto = false) {
  const router = createMemoryRouter(
    [
      { path: '/evaluaciones/:id', element: <PresentarEvaluacionPage /> },
      { path: '/mis-cursos/:id', element: <p>Curso abierto</p> },
    ],
    { initialEntries: ['/evaluaciones/e1'] },
  );
  const pagina = <RouterProvider router={router} />;
  render(modoEstricto ? <StrictMode>{pagina}</StrictMode> : pagina);
}

async function comenzar() {
  fireEvent.click(await screen.findByRole('button', { name: 'Iniciar evaluación' }));
  await screen.findByRole('heading', { name: '¿Qué se revisa primero?' });
}

describe('Presentar una evaluación', () => {
  beforeEach(() => {
    conSesion({ rol: 'EMPLEADO' });
    vi.spyOn(intentosService, 'miEvaluacion').mockResolvedValue(evaluacion());
    vi.spyOn(intentosService, 'iniciar').mockResolvedValue(intento());
    vi.spyOn(intentosService, 'responder').mockResolvedValue();
    vi.spyOn(intentosService, 'enviar').mockResolvedValue(resultado());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('abrir la página no inicia el intento, ni con StrictMode: empieza con "Iniciar evaluación"', async () => {
    abrir(true);
    expect(await screen.findByRole('heading', { name: 'Repaso del tema' })).toBeInTheDocument();
    expect(screen.getByText('Lee con calma.')).toBeInTheDocument();
    expect(intentosService.iniciar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar evaluación' }));
    await screen.findByRole('heading', { name: '¿Qué se revisa primero?' });
    expect(intentosService.iniciar).toHaveBeenCalledTimes(1);
  });

  it('con un intento abierto dice "Continuar evaluación" y restaura lo que había marcado', async () => {
    vi.mocked(intentosService.miEvaluacion).mockResolvedValue(evaluacion({ estado: 'EN_CURSO' }));
    const base = intento();
    vi.mocked(intentosService.iniciar).mockResolvedValue({ ...base, preguntas: [{ ...base.preguntas[0], marcadas: ['o2'] }, base.preguntas[1]] });
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar evaluación' }));
    expect(await screen.findByRole('radio', { name: 'Frenos' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Pregunta 1, respondida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pregunta 2, sin responder' })).toBeInTheDocument();
  });

  it('guarda al marcar; la múltiple usa casillas, lo indica y al quitar la última manda vacío', async () => {
    abrir();
    await comenzar();
    fireEvent.click(screen.getByRole('radio', { name: 'Frenos' }));
    await waitFor(() => expect(intentosService.responder).toHaveBeenCalledWith('i1', 'p1', ['o2']));
    expect(await screen.findByText('Guardado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    expect(await screen.findByText('Selecciona todas las correctas.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tarjeta' }));
    await waitFor(() => expect(intentosService.responder).toHaveBeenCalledWith('i1', 'p2', ['o3']));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Póliza' }));
    await waitFor(() => expect(intentosService.responder).toHaveBeenCalledWith('i1', 'p2', ['o3', 'o4']));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Tarjeta' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Póliza' }));
    await waitFor(() => expect(intentosService.responder).toHaveBeenLastCalledWith('i1', 'p2', []));
  });

  it('sin red avisa, no deja enviar y reintenta con la última respuesta', async () => {
    abrir();
    await comenzar();
    vi.mocked(intentosService.responder).mockRejectedValueOnce({ statusCode: 0, message: 'Sin conexión' });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole('radio', { name: 'Frenos' }));
    expect(await screen.findByText(/No se guardó/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar evaluación' }));
    expect(screen.queryByRole('dialog', { name: '¿Enviar la evaluación?' })).not.toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(3100));
    expect(intentosService.responder).toHaveBeenCalledTimes(2);
    expect(intentosService.responder).toHaveBeenLastCalledWith('i1', 'p1', ['o2']);
    expect(await screen.findByText('Guardado')).toBeInTheDocument();
  });

  it('revisar dice cuántas faltan y lleva a ellas; al enviar muestra el resultado sin las correctas', async () => {
    abrir();
    await comenzar();
    fireEvent.click(screen.getByRole('radio', { name: 'Frenos' }));
    await screen.findByText('Guardado');
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    expect(await screen.findByText('1 de 2 respondidas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ir a la pregunta 2' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar evaluación' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Enviar la evaluación?', hidden: true });
    expect(within(dialogo).getByText(/Te faltan 1 pregunta/)).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar evaluación', hidden: true }));

    expect(await screen.findByText('Reprobado')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText(/Necesitas 80 para aprobar. Te queda 1 intento./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Presentar otra vez' })).toBeInTheDocument();
    expect(screen.queryByText('Aceite')).not.toBeInTheDocument();
  });

  it('si falla el envío, avisa y deja volver a intentarlo', async () => {
    vi.mocked(intentosService.enviar).mockRejectedValueOnce({ statusCode: 0, message: 'Sin conexión' });
    abrir();
    await comenzar();
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Revisar y enviar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar evaluación' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Enviar la evaluación?', hidden: true });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar evaluación', hidden: true }));
    expect(await screen.findByText(/No se pudo enviar. Sin conexión/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Enviar evaluación' })[0]);
    const otra = await screen.findByRole('dialog', { name: '¿Enviar la evaluación?', hidden: true });
    fireEvent.click(within(otra).getByRole('button', { name: 'Enviar evaluación', hidden: true }));
    expect(await screen.findByText('Reprobado')).toBeInTheDocument();
    expect(intentosService.enviar).toHaveBeenCalledTimes(2);
  });

  it('al llegar a cero se envía solo, una sola vez', async () => {
    vi.mocked(intentosService.iniciar).mockResolvedValue(intento({ segundosRestantes: 2 }));
    abrir(true);
    await comenzar();
    expect(screen.getByText('00:02')).toBeInTheDocument();
    await waitFor(() => expect(intentosService.enviar).toHaveBeenCalled(), { timeout: 4000 });
    expect(await screen.findByText('Reprobado')).toBeInTheDocument();
    expect(intentosService.enviar).toHaveBeenCalledTimes(1);
  });

  it('si el servidor dice que ya expiró, muestra el resultado', async () => {
    vi.mocked(intentosService.responder).mockRejectedValueOnce({ statusCode: 422, code: 'INTENTO_EXPIRADO', message: 'Se acabó el tiempo' });
    abrir();
    await comenzar();
    fireEvent.click(screen.getByRole('radio', { name: 'Frenos' }));
    expect(await screen.findByText('Reprobado')).toBeInTheDocument();
  });

  it('salir avisa que las respuestas están guardadas y que el tiempo sigue, y vuelve al curso', async () => {
    vi.mocked(intentosService.iniciar).mockResolvedValue(intento({ segundosRestantes: 600 }));
    abrir();
    await comenzar();
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Salir de la evaluación?', hidden: true });
    expect(within(dialogo).getByText(/Tus respuestas están guardadas.*el tiempo sigue corriendo/)).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Salir', hidden: true }));
    expect(await screen.findByText('Curso abierto')).toBeInTheDocument();
    expect(intentosService.enviar).not.toHaveBeenCalled();
  });

  it('al aprobar la final aparece el momento "curso completado", con su folio y la descarga', async () => {
    vi.mocked(intentosService.miEvaluacion).mockResolvedValue(evaluacion({ temaId: null }));
    const certificado = { id: 'ce1', folio: 'GB-2026-000123' };
    vi.mocked(intentosService.iniciar).mockResolvedValue(intento({ resultado: resultado({ aprobado: true, calificacion: 100, esFinal: true, certificado }) }));
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar evaluación' }));

    expect(await screen.findByText('Curso completado. Certificado emitido · Folio GB-2026-000123')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descargar certificado' })).toHaveAttribute('href', '/api/v1/certificados/ce1/pdf');
  });

  it('al volver a una final aprobada sigue el folio y la descarga, sin poder repetirla', async () => {
    vi.mocked(intentosService.miEvaluacion).mockResolvedValue(evaluacion({ temaId: null, estado: 'APROBADA', ultimaCalificacion: 100, certificado: { id: 'ce1', folio: 'GB-2026-000123' } }));
    abrir();
    expect(await screen.findByText('Folio GB-2026-000123')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Descargar certificado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar evaluación' })).not.toBeInTheDocument();
  });

  it('bloqueada explica por qué y no deja comenzar', async () => {
    vi.mocked(intentosService.miEvaluacion).mockResolvedValue(evaluacion({ estado: 'BLOQUEADA' }));
    abrir();
    expect(await screen.findByText('Completa los materiales de este tema para presentarla.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar evaluación' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('agotada pide intentos al administrador', async () => {
    vi.mocked(intentosService.miEvaluacion).mockResolvedValue(evaluacion({ estado: 'AGOTADA', intentosRestantes: 0, ultimaCalificacion: 40 }));
    abrir();
    expect(await screen.findByText(/Pide a tu administrador/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar evaluación' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('quien entra como el empleado ve los datos, pero no puede comenzar', async () => {
    conSesion({ rol: 'EMPLEADO', entradoPor: { id: 'u9', nombre: 'Ana Ruiz' } });
    abrir();
    expect(await screen.findByText(/no se guarda nada en su nombre/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar evaluación' })).not.toBeInTheDocument();
  });

  it('una evaluación que no existe lo explica', async () => {
    vi.mocked(intentosService.miEvaluacion).mockRejectedValue({ statusCode: 404, message: 'No' });
    abrir();
    expect(await screen.findByText('Esta evaluación no existe o ya no está disponible')).toBeInTheDocument();
  });
});
