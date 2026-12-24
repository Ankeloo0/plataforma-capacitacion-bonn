import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import type { Material } from '../../cursos/types/contenido.types';
import { aprendizajeService } from '../services/aprendizaje.service';
import type { EvaluacionDelCurso, MiCursoDetalle, TemaDelEmpleado } from '../types/aprendizaje.types';
import { MiCursoPage } from './MiCursoPage';

const material = (
  datos: Partial<Material> & { completado?: boolean; bloqueado?: boolean; posicionSegundos?: number | null } = {},
): Material & { completado: boolean; bloqueado: boolean; posicionSegundos: number | null } => ({
  id: 'm1',
  temaId: 't1',
  titulo: 'Antes de empezar',
  descripcion: null,
  tipo: 'ENLACE',
  orden: 1,
  activo: true,
  duracionSegundos: 0,
  archivo: null,
  urlExterna: 'https://www.vw.com.mx/manual',
  contenido: null,
  actualizadoEn: '2026-10-08T15:00:00Z',
  completado: false,
  bloqueado: false,
  posicionSegundos: null,
  ...datos,
});

const tema = (datos: Partial<TemaDelEmpleado> = {}): TemaDelEmpleado => ({
  id: 't1',
  cursoId: 'c1',
  titulo: 'Introducción',
  descripcion: null,
  orden: 1,
  activo: true,
  actualizadoEn: '2026-10-08T15:00:00Z',
  estado: 'DISPONIBLE',
  evaluacion: null,
  materiales: [material()],
  ...datos,
});

const detalle = (datos: Partial<MiCursoDetalle> = {}): MiCursoDetalle => ({
  id: 'c1',
  titulo: 'Seguridad en el taller',
  descripcion: 'Lo básico para trabajar seguro.',
  portadaUrl: null,
  duracionHoras: 0,
  esObligatorio: true,
  fechaLimite: '2026-11-18',
  asignadoEn: '2026-10-19T15:00:00Z',
  temas: 1,
  temasCompletados: 0,
  avance: 0,
  estado: 'NO_INICIADO',
  contenido: [tema()],
  evaluacionFinal: null,
  ...datos,
});

//tema 1 con su primer material completado, tema 2 bloqueado
const enProceso = (completados: string[] = ['m1']) =>
  detalle({
    temas: 2,
    avance: 25,
    estado: 'EN_PROCESO',
    contenido: [
      tema({
        materiales: [
          material({ completado: completados.includes('m1') }),
          material({ id: 'm2', titulo: 'Equipo de protección', completado: completados.includes('m2') }),
        ],
      }),
      tema({
        id: 't2',
        titulo: 'Diagnóstico',
        orden: 2,
        estado: completados.includes('m2') ? 'DISPONIBLE' : 'BLOQUEADO',
        materiales: [material({ id: 'm3', temaId: 't2', titulo: 'Checklist', bloqueado: !completados.includes('m2') })],
      }),
    ],
  });

function abrir() {
  const router = createMemoryRouter([{ path: '/mis-cursos/:id', element: <MiCursoPage /> }], { initialEntries: ['/mis-cursos/c1'] });
  render(<RouterProvider router={router} />);
}

describe('Curso del empleado', () => {
  beforeEach(() => {
    conSesion({ rol: 'EMPLEADO' });
    vi.spyOn(aprendizajeService, 'registrarConsulta').mockResolvedValue();
  });
  afterEach(() => vi.restoreAllMocks());

  it('abre el curso con sus temas y el primer material, y vuelve a mis cursos', async () => {
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(detalle());
    abrir();

    expect(await screen.findByRole('heading', { name: '1.1 Antes de empezar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Seguridad en el taller' })).toBeInTheDocument();
    expect(screen.getByText('Vence 18 nov 2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mis cursos' })).toHaveAttribute('href', '/');
    const navegacion = screen.getByRole('navigation', { name: 'Temas del curso' });
    expect(within(navegacion).getByRole('button', { name: /Introducción/ })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' })).toHaveAttribute('href', 'https://www.vw.com.mx/manual');
  });

  it('el administrador que toma el curso vuelve a su página de mis cursos en el panel', async () => {
    conSesion({ rol: 'ADMIN' });
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(detalle());
    abrir();
    expect(await screen.findByRole('link', { name: 'Mis cursos' })).toHaveAttribute('href', '/mis-cursos');
  });

  it('continúa donde se quedó, registra la consulta y muestra el avance en la barra', async () => {
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(enProceso());
    const consulta = vi.mocked(aprendizajeService.registrarConsulta);
    abrir();

    //el primer material sin completar del tema disponible
    expect(await screen.findByRole('heading', { name: '1.2 Equipo de protección' })).toBeInTheDocument();
    await waitFor(() => expect(consulta).toHaveBeenCalledWith('m2'));
    expect(consulta).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('progressbar', { name: 'Avance del curso' })).toHaveAttribute('aria-valuenow', '25');

    const materiales = screen.getByRole('list', { name: 'Materiales del tema 1' });
    expect(within(materiales).getByRole('button', { name: /Antes de empezar.*completado/ })).toBeInTheDocument();

    //abrir otro material cuenta otra consulta
    fireEvent.click(within(materiales).getByRole('button', { name: /1\.1 Antes de empezar/ }));
    await waitFor(() => expect(consulta).toHaveBeenLastCalledWith('m1'));
    expect(screen.getByText('Completado')).toBeInTheDocument();
  });

  it('un tema bloqueado no se abre y lo explica; tampoco se llega a él con "Siguiente"', async () => {
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(enProceso());
    abrir();

    const bloqueado = await screen.findByRole('button', { name: /Diagnóstico/ });
    expect(bloqueado).toHaveAttribute('aria-disabled', 'true');
    expect(bloqueado).toHaveAttribute('title', 'Completa el tema 1 para desbloquear este tema.');
    expect(within(bloqueado).getByText('Bloqueado')).toBeInTheDocument();
    fireEvent.click(bloqueado);
    expect(screen.queryByRole('list', { name: 'Materiales del tema 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Siguiente:/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('un enlace se completa solo al abrirlo y se vuelve a pedir el curso para desbloquear el siguiente tema', async () => {
    const obtener = vi.spyOn(aprendizajeService, 'obtener').mockResolvedValueOnce(enProceso()).mockResolvedValue(enProceso(['m1', 'm2']));
    const completar = vi.spyOn(aprendizajeService, 'completar').mockResolvedValue();
    abrir();

    expect(await screen.findByText('Se completa al abrir el enlace.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar como completado' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' }));
    await waitFor(() => expect(completar).toHaveBeenCalledWith('m2'));
    await waitFor(() => expect(obtener).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Completado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Diagnóstico/ })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('button', { name: /^Siguiente:/ })).not.toHaveAttribute('aria-disabled');
  });

  it('si completar falla, abrir el material otra vez lo vuelve a intentar', async () => {
    const obtener = vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(enProceso());
    const completar = vi
      .spyOn(aprendizajeService, 'completar')
      .mockRejectedValueOnce({ statusCode: 0, message: 'No se pudo conectar con el servidor.' })
      .mockResolvedValue();
    abrir();

    fireEvent.click(await screen.findByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' }));
    //despues del error se vuelve a pedir el curso
    await waitFor(() => expect(obtener).toHaveBeenCalledTimes(2));
    fireEvent.click(await screen.findByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' }));
    await waitFor(() => expect(completar).toHaveBeenCalledTimes(2));
  });

  it('un curso que ya no tiene asignado explica por qué y lleva a sus cursos', async () => {
    vi.spyOn(aprendizajeService, 'obtener').mockRejectedValue({ statusCode: 404, code: 'CURSO_NO_ENCONTRADO', message: 'No existe' });
    abrir();
    expect(await screen.findByText('Este curso no existe o ya no lo tienes asignado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver mis cursos' })).toHaveAttribute('href', '/');
  });

  it('quien entra como el empleado ve su avance, pero no registra consultas ni completa materiales', async () => {
    conSesion({ rol: 'EMPLEADO', entradoPor: { id: 's1', nombre: 'Superusuario' } });
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(enProceso());
    const completar = vi.spyOn(aprendizajeService, 'completar');
    abrir();

    expect(await screen.findByText(/no se guarda nada en su nombre/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Abrir enlace (se abre en otra pestaña)' }));
    expect(completar).not.toHaveBeenCalled();
    expect(aprendizajeService.registrarConsulta).not.toHaveBeenCalled();
  });

  it('dentro del tema el siguiente material se abre al completar el anterior, y la barra dice en cuál va', async () => {
    vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(
      detalle({ contenido: [tema({ materiales: [material(), material({ id: 'm2', titulo: 'Equipo de protección', bloqueado: true })] })] }),
    );
    abrir();

    const materiales = await screen.findByRole('list', { name: 'Materiales del tema 1' });
    const cerrado = within(materiales).getByRole('button', { name: /Equipo de protección.*bloqueado/ });
    expect(cerrado).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(cerrado);
    expect(screen.getByRole('heading', { name: '1.1 Antes de empezar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Siguiente:/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('0 de 2 materiales · vas en el 1.1')).toBeInTheDocument();
  });
  describe('Continuar un video donde se quedó', () => {
    const conVideo = (posicionSegundos: number | null) =>
      detalle({
        contenido: [
          tema({
            materiales: [
              material({
                tipo: 'VIDEO',
                titulo: 'Recepción en video',
                urlExterna: null,
                duracionSegundos: 600,
                archivo: { id: 'a1', url: '/api/v1/archivos/a1', nombreOriginal: 'recepcion.mp4', mimeType: 'video/mp4', tamanoBytes: 1000, estado: 'LISTO' },
                posicionSegundos,
              }),
            ],
          }),
        ],
      });

    //jsdom no carga videos: se simula que ya se conoce su duracion
    async function videoCargado(duracion = 600) {
      const video = (await screen.findByLabelText('Recepción en video')) as HTMLVideoElement;
      Object.defineProperty(video, 'duration', { value: duracion, configurable: true });
      fireEvent.loadedMetadata(video);
      return video;
    }

    it('continúa en el segundo donde se quedó, guarda donde va al pausar y al terminar vuelve al principio', async () => {
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(conVideo(95));
      const guardar = vi.spyOn(aprendizajeService, 'guardarPosicion').mockResolvedValue();
      const completar = vi.spyOn(aprendizajeService, 'completar').mockResolvedValue();
      abrir();

      const video = await videoCargado();
      expect(video.currentTime).toBe(95);

      video.currentTime = 130.6;
      fireEvent.pause(video);
      expect(guardar).toHaveBeenLastCalledWith('m1', 130);

      //sin cambios no se vuelve a guardar
      fireEvent.pause(video);
      expect(guardar).toHaveBeenCalledTimes(1);

      video.currentTime = 150;
      fireEvent.ended(video);
      expect(guardar).toHaveBeenLastCalledWith('m1', 0);
      expect(completar).toHaveBeenCalledWith('m1');
    });

    it('abrirlo o salir antes de que cargue no borra dónde se quedó, aun con el montaje doble de StrictMode', async () => {
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(conVideo(95));
      const guardar = vi.spyOn(aprendizajeService, 'guardarPosicion').mockResolvedValue();
      const router = createMemoryRouter([{ path: '/mis-cursos/:id', element: <MiCursoPage /> }], { initialEntries: ['/mis-cursos/c1'] });
      const { unmount } = render(
        <StrictMode>
          <RouterProvider router={router} />
        </StrictMode>,
      );

      await screen.findByLabelText('Recepción en video');
      unmount();
      expect(guardar).not.toHaveBeenCalled();
    });

    it('si se quedó casi al final, empieza desde el principio', async () => {
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(conVideo(598));
      abrir();
      expect((await videoCargado()).currentTime).toBe(0);
    });

    it('quien entra como el empleado ve dónde se quedó, pero no lo cambia', async () => {
      conSesion({ rol: 'EMPLEADO', entradoPor: { id: 'u9', nombre: 'Juan Pérez' } });
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(conVideo(95));
      const guardar = vi.spyOn(aprendizajeService, 'guardarPosicion').mockResolvedValue();
      abrir();

      const video = await videoCargado();
      expect(video.currentTime).toBe(95);
      video.currentTime = 130;
      fireEvent.pause(video);
      expect(guardar).not.toHaveBeenCalled();
    });
  });
  describe('Evaluaciones en el visor', () => {
    const evaluacion = (datos: Partial<EvaluacionDelCurso> = {}): EvaluacionDelCurso => ({
      id: 'e1',
      titulo: 'Repaso del tema',
      estado: 'DISPONIBLE',
      tiempoLimiteMinutos: 20,
      preguntas: 5,
      intentosRestantes: null,
      calificacion: null,
      ...datos,
    });

    it('con los materiales completos, la evaluación del tema es lo que sigue y lleva a presentarla', async () => {
      vi.spyOn(aprendizajeService, 'completar').mockResolvedValue();
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(
        detalle({ contenido: [tema({ materiales: [material({ completado: true })], evaluacion: evaluacion() })] }),
      );
      abrir();
      expect(await screen.findByRole('link', { name: 'Repaso del tema' })).toHaveAttribute('href', '/evaluaciones/e1');
      expect(screen.getByText('5 preguntas · 20 min')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Ir a la evaluación/ })).toBeInTheDocument();
    });

    it('bloqueada no se abre y explica por qué', async () => {
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(detalle({ contenido: [tema({ evaluacion: evaluacion({ estado: 'BLOQUEADA' }) })] }));
      abrir();
      expect(await screen.findByText(/bloqueada: Completa los materiales de este tema/)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Repaso del tema/ })).not.toBeInTheDocument();
    });

    it('la final aparece al terminar la lista, con su calificación si está aprobada', async () => {
      vi.spyOn(aprendizajeService, 'obtener').mockResolvedValue(
        detalle({ evaluacionFinal: evaluacion({ id: 'f1', titulo: 'Evaluación final', estado: 'APROBADA', calificacion: 90 }) }),
      );
      abrir();
      expect(await screen.findByRole('link', { name: /Evaluación final/ })).toHaveAttribute('href', '/evaluaciones/f1');
      expect(screen.getByText('Aprobada · 90')).toBeInTheDocument();
    });
  });
});
