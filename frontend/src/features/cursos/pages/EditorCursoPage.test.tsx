import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { useToastStore } from '../../../components/ui/toast.store';
import { conSesion } from '../../../test/sesion';
import { elegirOpcion, opcionesDe } from '../../../test/selector';
import { contenidoService } from '../services/contenido.service';
import { catalogoSabService } from '../../catalogo/services/catalogo-sab.service';
import { alcanceService } from '../../selector-sucursales/services/alcance.service';
import { empresasService } from '../../empresas/services/empresas.service';
import { marcasService } from '../../marcas/services/marcas.service';
import { cursosService } from '../services/cursos.service';
import { destinosService } from '../services/destinos.service';
import { evaluacionesService } from '../../evaluaciones/services/evaluaciones.service';
import type { EvaluacionResumen } from '../../evaluaciones/types/evaluaciones.types';
import type { Material, Tema } from '../types/contenido.types';
import type { Curso } from '../types/cursos.types';
import type { Destino } from '../types/destinos.types';
import { EditorCursoPage } from './EditorCursoPage';

const curso = (datos: Partial<Curso> = {}): Curso => ({
  id: 'c1',
  titulo: 'Seguridad en el taller',
  descripcion: null,
  portadaUrl: null,
  duracionHoras: 1.42,
  esObligatorio: false,
  fechaLimite: null,
  calificacionMinima: 80,
  estado: 'BORRADOR',
  publicadoEn: null,
  puedeEditar: true,
  puedePublicar: false,
  puedeArchivar: false,
  puedeEliminar: true,
  creadoEn: '2026-10-08T15:00:00Z',
  creadoPor: 'jperez Juan Pérez',
  actualizadoEn: '2026-10-08T15:00:00.123Z',
  actualizadoPor: null,
  ...datos,
});

const material = (datos: Partial<Material>): Material => ({
  id: 'm1',
  temaId: 't1',
  titulo: 'Material',
  descripcion: null,
  tipo: 'PDF',
  orden: 1,
  activo: true,
  duracionSegundos: 0,
  archivo: null,
  urlExterna: null,
  contenido: null,
  actualizadoEn: '2026-10-08T15:00:00Z',
  ...datos,
});

const archivo = (tamanoBytes: number) => ({
  id: 'a1',
  url: '/api/v1/archivos/a1/contenido',
  nombreOriginal: 'archivo',
  mimeType: 'application/pdf',
  tamanoBytes,
  estado: 'LISTO' as const,
});

const temas = (): Tema[] => [
  {
    id: 't1',
    cursoId: 'c1',
    titulo: 'Introducción',
    descripcion: null,
    orden: 1,
    activo: true,
    actualizadoEn: '2026-10-08T15:00:00Z',
    materiales: [
      material({ id: 'm1', tipo: 'VIDEO', titulo: 'Bienvenida', duracionSegundos: 720, archivo: archivo(80 * 1024 * 1024) }),
      material({ id: 'm2', tipo: 'PDF', titulo: 'Reglamento', archivo: archivo(2.3 * 1024 * 1024) }),
      material({ id: 'm3', tipo: 'ENLACE', titulo: 'Manual', urlExterna: 'https://www.vw.com.mx/manual', activo: false }),
      material({
        id: 'm4',
        tipo: 'ARTICULO',
        titulo: 'Recepción del vehículo',
        duracionSegundos: 240,
        contenido: '<h2>Antes de empezar</h2><p>Saluda al cliente y revisa la orden.</p><ul><li>Kilometraje</li></ul>',
      }),
    ],
  },
  { id: 't2', cursoId: 'c1', titulo: 'Equipo de protección', descripcion: null, orden: 2, activo: true, actualizadoEn: '2026-10-08T15:00:00Z', materiales: [] },
];

function abrir() {
  const router = createMemoryRouter(
    [
      { path: '/cursos/:id/editar', element: <EditorCursoPage /> },
      { path: '/cursos/:id/vista-previa', element: <p>Pantalla de vista previa</p> },
      { path: '/cursos/:id/evaluaciones/:evaluacionId', element: <p>Editor de la evaluación</p> },
      { path: '/cursos', element: <p>Listado de cursos</p> },
    ],
    { initialEntries: ['/cursos/c1/editar'] },
  );
  render(<RouterProvider router={router} />);
}

const evaluacion = (datos: Partial<EvaluacionResumen> = {}): EvaluacionResumen => ({
  id: 'e1',
  cursoId: 'c1',
  temaId: null,
  titulo: 'Evaluación final',
  tiempoLimiteMinutos: null,
  maxIntentos: null,
  preguntasPorIntento: null,
  preguntasActivas: 0,
  actualizadoEn: '2026-10-19T15:00:00Z',
  ...datos,
});

describe('Editor de contenido del curso', () => {
  beforeEach(() => {
    vi.spyOn(evaluacionesService, 'listar').mockResolvedValue([]);
  });
  afterEach(() => vi.restoreAllMocks());

  it('muestra el plan de estudios con el dato de cada material y la duración del curso', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    abrir();

    const plan = await screen.findByRole('list', { name: 'Temas del curso' });
    expect(within(plan).getByRole('heading', { name: 'Introducción' })).toBeInTheDocument();
    expect(screen.getByText('Video · 12 min')).toBeInTheDocument();
    expect(screen.getByText('PDF · 2.3 MB')).toBeInTheDocument();
    //cada material es un subtema numerado con su tema, sin icono de tipo
    const materiales = within(plan).getByRole('list', { name: 'Materiales del tema 1' });
    expect(within(materiales).getAllByRole('listitem').map((li) => li.querySelector('span')?.textContent)).toEqual([
      '1.1 Bienvenida',
      '1.2 Reglamento',
      '1.3 Manual',
      '1.4 Recepción del vehículo',
    ]);
    expect(screen.getByText('Enlace · vw.com.mx')).toBeInTheDocument();
    expect(screen.getByText('Página · 4 min')).toBeInTheDocument();
    expect(screen.getByText('Oculto')).toBeInTheDocument();
    expect(screen.getByText('Sin materiales')).toBeInTheDocument();
    expect(screen.getByText('1 h 25 min')).toBeInTheDocument();
    expect(screen.getByText('2 temas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mover el tema 1, Introducción' })).toBeInTheDocument();
  });

  it('mientras un video se comprime revisa el plan cada 5 s y quita "Procesando" al terminar', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    const procesando = temas();
    procesando[0].materiales[0].archivo = { ...archivo(80 * 1024 * 1024), estado: 'PROCESANDO' };
    const listarTemas = vi.spyOn(contenidoService, 'listarTemas').mockResolvedValueOnce(procesando).mockResolvedValue(temas());
    abrir();

    expect(await screen.findByText('Procesando')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(5000);
    await waitFor(() => expect(screen.queryByText('Procesando')).not.toBeInTheDocument());
    expect(listarTemas).toHaveBeenCalledTimes(2);

    // Sin videos en proceso ya no vuelve a pedir el plan
    await vi.advanceTimersByTimeAsync(15000);
    expect(listarTemas).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('sin permiso de edición se consulta sin asas, sin menús de edición ni botón para agregar', async () => {
    conSesion({ permisos: ['CURSOS_ASIGNAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedeEditar: false }));
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    abrir();

    expect(await screen.findByText('Solo consulta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mover/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar tema' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Datos del curso' })).not.toBeInTheDocument();
  });

  it('un curso sin temas invita a agregar el primero', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ duracionHoras: 0 }));
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue([]);
    const crearTema = vi.spyOn(contenidoService, 'crearTema').mockResolvedValue(temas()[1]);
    abrir();

    expect(await screen.findByText('Este curso todavía no tiene temas')).toBeInTheDocument();
    expect(screen.getByText('Sin duración')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Agregar tema' }));
    fireEvent.change(screen.getByLabelText(/Título/), { target: { value: 'Introducción' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agregar tema' }));

    await waitFor(() => expect(crearTema).toHaveBeenCalledWith('c1', { titulo: 'Introducción', descripcion: null }));
  });

  it('agrega un PDF: la subida empieza al elegirlo y el título sale del nombre del archivo', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const subir = vi.spyOn(contenidoService, 'subirArchivo').mockImplementation(async (_archivo, alAvanzar) => {
      alAvanzar(100);
      return { id: 'nuevo', nombreOriginal: 'Guia de frenos.pdf', mimeType: 'application/pdf', tamanoBytes: 1024, tipoMaterial: 'PDF' };
    });
    const crear = vi.spyOn(contenidoService, 'crearMaterial').mockResolvedValue(material({}));
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 2' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /PDF/ }));
    const entrada = panel.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['%PDF'], 'Guia de frenos.pdf', { type: 'application/pdf' })] } });

    expect(await within(panel).findByText('Subido · 1 KB')).toBeInTheDocument();
    expect(subir).toHaveBeenCalled();
    expect(within(panel).getByLabelText(/Título/)).toHaveValue('Guia de frenos');
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar material' }));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith('t2', 'PDF', { titulo: 'Guia de frenos', descripcion: null, archivoId: 'nuevo' }),
    );
  });

  it('no deja guardar mientras sube y pide confirmar antes de cerrar el panel', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    vi.spyOn(contenidoService, 'subirArchivo').mockImplementation((_archivo, alAvanzar) => {
      alAvanzar(45);
      return new Promise(() => undefined);
    });
    const crear = vi.spyOn(contenidoService, 'crearMaterial');
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 1' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /Video/ }));
    const entrada = panel.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['video'], 'bienvenida.mp4', { type: 'video/mp4' })] } });

    expect(await within(panel).findByRole('progressbar', { name: 'Subiendo bienvenida.mp4' })).toHaveAttribute('aria-valuenow', '45');
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar material' }));
    expect(crear).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByRole('button', { name: 'Cerrar' }));
    expect(await screen.findByRole('dialog', { name: '¿Cancelar la subida?' })).toBeInTheDocument();
  });

  it('rechaza antes de subir un archivo que pasa el límite de su tipo', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const subir = vi.spyOn(contenidoService, 'subirArchivo');
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 1' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /PDF/ }));
    const grande = new File(['x'], 'enorme.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 31 * 1024 * 1024 });
    fireEvent.change(panel.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [grande] } });

    expect(await within(panel).findByText('El archivo pesa más de 30 MB, el máximo para este tipo.')).toBeInTheDocument();
    expect(subir).not.toHaveBeenCalled();
  });

  it('una página nueva no se guarda sin contenido y el panel se ensancha para escribirla', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const crear = vi.spyOn(contenidoService, 'crearMaterial');
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 2' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /Página/ }));

    expect(within(panel).getByRole('toolbar', { name: 'Formato de la página' })).toBeInTheDocument();
    expect(panel.querySelector('[data-panel-amplio]')).not.toBeNull();
    expect(within(panel).getByText('Sin texto todavía')).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText(/Título/), { target: { value: 'Recepción' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar material' }));

    expect(await within(panel).findByText('Escribe el contenido de la página.')).toBeInTheDocument();
    expect(crear).not.toHaveBeenCalled();
  });

  it('al editar una página muestra su formato y envía su contenido', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const actualizar = vi.spyOn(contenidoService, 'actualizarMaterial').mockResolvedValue(material({}));
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Recepción del vehículo' }));
    expect(screen.queryByRole('button', { name: 'Abrir' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar material' }));
    const panel = screen.getByRole('dialog', { name: 'Editar material' });

    expect(within(panel).getByRole('heading', { level: 2, name: 'Antes de empezar' })).toBeInTheDocument();
    expect(within(panel).getByText('Kilometraje')).toBeInTheDocument();
    expect(within(panel).getByText('11 palabras · 1 min de lectura')).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith(
        'm4',
        expect.objectContaining({ titulo: 'Recepción del vehículo', contenido: expect.stringContaining('<h2>Antes de empezar</h2>') }),
        '2026-10-08T15:00:00Z',
      ),
    );
  });

  it('sube una imagen, pide su descripción y la inserta en la página', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const subir = vi.spyOn(contenidoService, 'subirArchivo').mockImplementation(async (_archivo, alAvanzar) => {
      alAvanzar(100);
      return { id: 'img-1', nombreOriginal: 'motor.png', mimeType: 'image/webp', tamanoBytes: 2048, tipoMaterial: 'IMAGEN' };
    });
    const crear = vi.spyOn(contenidoService, 'crearMaterial').mockResolvedValue(material({}));
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 2' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /Página/ }));
    fireEvent.change(within(panel).getByLabelText(/Título/), { target: { value: 'Motor' } });

    fireEvent.click(within(panel).getByRole('button', { name: 'Imagen' }));
    const entrada = panel.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'motor.png', { type: 'image/png' })] } });

    const descripcion = await within(panel).findByLabelText('Descripción de la imagen');
    fireEvent.click(within(panel).getByRole('button', { name: 'Insertar imagen' }));
    expect(await within(panel).findByText(/Describe la imagen en pocas palabras/)).toBeInTheDocument();

    fireEvent.change(descripcion, { target: { value: 'Motor TSI' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Insertar imagen' }));
    expect(await within(panel).findByRole('img', { name: 'Motor TSI' })).toHaveAttribute('src', '/api/v1/archivos/img-1/contenido');
    expect(within(panel).getByText('Sin texto todavía · 1 imagen')).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar material' }));
    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith(
        't2',
        'ARTICULO',
        expect.objectContaining({ contenido: expect.stringContaining('src="/api/v1/archivos/img-1/contenido" alt="Motor TSI"') }),
      ),
    );
    expect(subir).toHaveBeenCalledTimes(1);
  });

  it('al cancelar una imagen subida que no se insertó, la descarta', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    vi.spyOn(contenidoService, 'subirArchivo').mockResolvedValue({
      id: 'img-2',
      nombreOriginal: 'a.png',
      mimeType: 'image/webp',
      tamanoBytes: 10,
      tipoMaterial: 'IMAGEN',
    });
    const descartar = vi.spyOn(contenidoService, 'descartarArchivo').mockResolvedValue();
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar material al tema 2' }));
    const panel = screen.getByRole('dialog', { name: 'Nuevo material' });
    fireEvent.click(within(panel).getByRole('radio', { name: /Página/ }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Imagen' }));
    fireEvent.change(panel.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    await within(panel).findByLabelText('Descripción de la imagen');
    //el primer Cancelar es el del panel de la imagen; el otro es el del material
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Cancelar' })[0]);

    expect(descartar).toHaveBeenCalledWith('img-2');
    expect(within(panel).queryByLabelText('Descripción de la imagen')).not.toBeInTheDocument();
  });

  it('al editar los datos del curso envía el actualizadoEn que leyó y muestra el aviso si otro guardó antes', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    const actualizar = vi.spyOn(cursosService, 'actualizar').mockRejectedValue({
      statusCode: 409,
      code: 'CURSO_MODIFICADO',
      message: 'Este curso cambió mientras lo editabas. Recarga para ver los cambios.',
    });
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Datos del curso' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Este curso cambió mientras lo editabas. Recarga para ver los cambios.')).toBeInTheDocument();
    expect(actualizar).toHaveBeenCalledWith('c1', expect.objectContaining({ titulo: 'Seguridad en el taller' }), '2026-10-08T15:00:00.123Z');
  });

  it('si una acción del menú falla, lo avisa con la opción de recargar', async () => {
    conSesion({ permisos: ['CURSOS_GESTIONAR'] });
    vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
    vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
    vi.spyOn(contenidoService, 'cambiarVisibilidadTema').mockRejectedValue({ statusCode: 409, message: 'Este curso cambió mientras lo editabas.' });
    abrir();

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones del tema Introducción' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar' }));

    expect(await screen.findByText('Este curso cambió mientras lo editabas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
  });

  describe('ciclo de vida', () => {
    const menuDelCurso = () => screen.getByRole('button', { name: 'Más acciones del curso' });

    it('publica un borrador y vuelve a pedir el curso para mostrar su estado', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      const obtener = vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedePublicar: true, puedeArchivar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const publicar = vi.spyOn(cursosService, 'publicar').mockResolvedValue(curso({ estado: 'PUBLICADO' }));
      abrir();

      fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
      expect(publicar).toHaveBeenCalledWith('c1');
      await waitFor(() => expect(obtener).toHaveBeenCalledTimes(2));
    });

    it('al publicar avisa a cuántos empleados les llegó por primera vez', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedePublicar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(cursosService, 'publicar').mockResolvedValue(curso({ estado: 'PUBLICADO', empleadosNuevos: 12 }));
      abrir();

      fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
      await waitFor(() => expect(useToastStore.getState().toasts.map((t) => t.texto)).toContain('Curso publicado: llegó a 12 empleados nuevos'));
    });

    it('si falta contenido muestra el motivo de la API', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedePublicar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(cursosService, 'publicar').mockRejectedValue({
        statusCode: 422,
        code: 'CURSO_INCOMPLETO',
        message: 'Cada tema visible necesita al menos un material visible. Revisa: "Equipo de protección".',
      });
      abrir();

      fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
      expect(await screen.findByText(/Revisa: "Equipo de protección"/)).toBeInTheDocument();
    });

    it('sin permiso para publicar no ve el botón, pero sí la vista previa', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedePublicar: false, puedeArchivar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      abrir();

      fireEvent.click(await screen.findByRole('button', { name: 'Vista previa' }));
      expect(await screen.findByText('Pantalla de vista previa')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument();
    });

    it('archiva un curso publicado después de confirmar', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ estado: 'PUBLICADO', puedePublicar: true, puedeArchivar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const archivar = vi.spyOn(cursosService, 'archivar').mockResolvedValue(curso({ estado: 'ARCHIVADO' }));
      abrir();

      await screen.findByText('Seguridad en el taller', { selector: 'h1' });
      expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument();
      fireEvent.click(menuDelCurso());
      fireEvent.click(screen.getByRole('button', { name: 'Archivar curso' }));
      const dialogo = screen.getByRole('dialog', { name: '¿Archivar el curso?' });
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Archivar curso' }));

      await waitFor(() => expect(archivar).toHaveBeenCalledWith('c1'));
    });

    it('reactiva un curso archivado', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ estado: 'ARCHIVADO', puedePublicar: true, puedeArchivar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const reactivar = vi.spyOn(cursosService, 'reactivar').mockResolvedValue(curso({ estado: 'PUBLICADO' }));
      abrir();

      await screen.findByText('Seguridad en el taller', { selector: 'h1' });
      fireEvent.click(menuDelCurso());
      fireEvent.click(screen.getByRole('button', { name: 'Reactivar curso' }));
      await waitFor(() => expect(reactivar).toHaveBeenCalledWith('c1'));
    });

    it('elimina un borrador después de confirmar y vuelve al listado', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const eliminar = vi.spyOn(cursosService, 'eliminar').mockResolvedValue();
      abrir();

      await screen.findByText('Seguridad en el taller', { selector: 'h1' });
      fireEvent.click(menuDelCurso());
      fireEvent.click(screen.getByRole('button', { name: 'Eliminar borrador' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: '¿Eliminar el borrador?' })).getByRole('button', { name: 'Eliminar borrador' }));

      expect(await screen.findByText('Listado de cursos')).toBeInTheDocument();
      expect(eliminar).toHaveBeenCalledWith('c1');
    });
  });

  describe('Destinos y a quién llega', () => {
    const destino = (datos: Partial<Destino>): Destino => ({
      id: 'd1',
      tipo: 'MARCA',
      empresa: null,
      marca: { id: 21, nombre: 'Volkswagen' },
      sucursal: null,
      empleado: null,
      area: null,
      puesto: { id: 41, nombre: 'Asesor de servicio' },
      diasParaCompletar: 30,
      empleados: 12,
      puedeRetirar: true,
      creadoEn: '2026-10-15T15:00:00Z',
      creadoPor: 'Superusuario',
      ...datos,
    });

    it('sin "Asignar cursos" no muestra las pestañas ni pide los destinos', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const listar = vi.spyOn(destinosService, 'listar');
      abrir();

      await screen.findByRole('list', { name: 'Temas del curso' });
      expect(screen.queryByRole('tab', { name: 'Destinos' })).not.toBeInTheDocument();
      expect(listar).not.toHaveBeenCalled();
    });

    it('lista cada destino con su filtro, su plazo y a cuántos empleados llega; uno ajeno no se retira', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([
        destino({}),
        destino({
          id: 'd2',
          tipo: 'SUCURSAL',
          marca: null,
          sucursal: { id: 11, nombre: 'VW Oaxaca', empresa: 'Grupo Bonn' },
          puesto: null,
          area: { id: 31, nombre: 'Ventas' },
          diasParaCompletar: null,
          empleados: 4,
          puedeRetirar: false,
          creadoPor: 'Ana Ruiz',
        }),
      ]);
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      const filas = within(await screen.findByRole('table', { name: 'Destinos del curso' })).getAllByRole('row');
      expect(within(filas[1]).getByText('Marca Volkswagen')).toBeInTheDocument();
      expect(within(filas[1]).getByText('Puesto: Asesor de servicio')).toBeInTheDocument();
      expect(within(filas[1]).getByText('30 días')).toBeInTheDocument();
      expect(within(filas[1]).getByText('12')).toBeInTheDocument();
      expect(within(filas[1]).getByRole('button', { name: 'Retirar' })).toBeInTheDocument();
      expect(within(filas[2]).getByText('VW Oaxaca · Grupo Bonn')).toBeInTheDocument();
      expect(within(filas[2]).getByText('Área: Ventas')).toBeInTheDocument();
      expect(within(filas[2]).getByText('Sin plazo')).toBeInTheDocument();
      expect(within(filas[2]).queryByRole('button', { name: 'Retirar' })).not.toBeInTheDocument();
      expect(within(filas[2]).queryByRole('button', { name: /Editar/ })).not.toBeInTheDocument();
      expect(screen.getByText(/Llegará a estos empleados al publicarlo/)).toBeInTheDocument();
    });

    it('al administrador solo le ofrece sus sucursales o sus empleados, y con fecha fija no pide días', async () => {
      conSesion({ permisos: ['CURSOS_ASIGNAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ fechaLimite: '2026-12-15' }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([]);
      vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarAreas').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarPuestos').mockResolvedValue([]);
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Agregar destino' }));
      const tipo = await screen.findByLabelText(/Dirigido a/);
      expect(within(tipo).getAllByRole('option').map((o) => o.textContent)).toEqual(['Una sucursal', 'Un empleado']);
      expect(screen.getByLabelText('Días para completarlo')).toBeDisabled();
      expect(screen.getByText(/fecha límite fija \(15 dic 2026\)/)).toBeInTheDocument();
    });

    it('el superusuario agrega una marca activa de SAB hasta un puesto, con los ids de SAB como números', async () => {
      conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([]);
      vi.spyOn(destinosService, 'repetidos').mockResolvedValue({ total: 0, empleados: [] });
      vi.spyOn(empresasService, 'listar').mockResolvedValue([]);
      vi.spyOn(marcasService, 'listar').mockResolvedValue([
        { id: 21, nombre: 'Volkswagen', activo: true, sucursales: 4, empresas: 2, logoUrl: null, instruccionesAsistente: null, actualizadoEn: null, actualizadoPor: null },
        { id: 22, nombre: 'Seat', activo: false, sucursales: 0, empresas: 0, logoUrl: null, instruccionesAsistente: null, actualizadoEn: null, actualizadoPor: null },
      ]);
      vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarAreas').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarPuestos').mockResolvedValue([
        { id: 41, nombre: 'Asesor de servicio', activo: true },
        { id: 42, nombre: 'Lavador', activo: false },
      ]);
      const agregar = vi.spyOn(destinosService, 'agregar').mockResolvedValue({ ...destino({}), empleadosNuevos: 0 });
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Agregar destino' }));
      fireEvent.change(await screen.findByLabelText(/Dirigido a/), { target: { value: 'MARCA' } });
      const marca = await screen.findByLabelText(/^Marca/);
      await waitFor(() => expect(within(marca).getAllByRole('option').map((o) => o.textContent)).toEqual(['Elige una marca', 'Volkswagen']));
      fireEvent.change(marca, { target: { value: '21' } });
      fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: 'puesto' } });
      const puesto = await screen.findByLabelText(/^Puesto/);
      expect(puesto).toHaveAttribute('placeholder', 'Elige un puesto');
      expect(opcionesDe(puesto)).toEqual(['Asesor de servicio']);
      await elegirOpcion(puesto, 'Asesor de servicio');
      fireEvent.change(screen.getByLabelText('Días para completarlo'), { target: { value: '30' } });
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agregar destino' }));

      await waitFor(() => expect(agregar).toHaveBeenCalledWith('c1', { tipo: 'MARCA', marcaId: 21, puestoId: 41, diasParaCompletar: 30 }));
    });

    it('al agregar el primer destino aparece Publicar sin recargar la página', async () => {
      conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
      const obtener = vi.spyOn(cursosService, 'obtener').mockResolvedValueOnce(curso()).mockResolvedValue(curso({ puedePublicar: true }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValueOnce([]).mockResolvedValue([destino({})]);
      vi.spyOn(destinosService, 'repetidos').mockResolvedValue({ total: 0, empleados: [] });
      vi.spyOn(empresasService, 'listar').mockResolvedValue([]);
      vi.spyOn(marcasService, 'listar').mockResolvedValue([]);
      vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarAreas').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarPuestos').mockResolvedValue([]);
      vi.spyOn(destinosService, 'agregar').mockResolvedValue({ ...destino({}), empleadosNuevos: 0 });
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      expect(screen.queryByRole('button', { name: 'Publicar' })).not.toBeInTheDocument();
      fireEvent.click(await screen.findByRole('button', { name: 'Agregar destino' }));
      fireEvent.change(await screen.findByLabelText(/Dirigido a/), { target: { value: 'TODOS' } });
      fireEvent.change(screen.getByLabelText('Días para completarlo'), { target: { value: '30' } });
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Agregar destino' }));

      expect(await screen.findByRole('button', { name: 'Publicar' })).toBeInTheDocument();
      expect(obtener).toHaveBeenCalledTimes(2);
    });

    function prepararEdicion(estado: 'BORRADOR' | 'PUBLICADO' = 'BORRADOR') {
      conSesion({ rol: 'SUPERUSUARIO', sucursales: [] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ estado }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([destino({})]);
      vi.spyOn(destinosService, 'repetidos').mockResolvedValue({ total: 0, empleados: [] });
      vi.spyOn(empresasService, 'listar').mockResolvedValue([]);
      vi.spyOn(marcasService, 'listar').mockResolvedValue([
        { id: 21, nombre: 'Volkswagen', activo: true, sucursales: 4, empresas: 2, logoUrl: null, instruccionesAsistente: null, actualizadoEn: null, actualizadoPor: null },
      ]);
      vi.spyOn(alcanceService, 'listarSucursales').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarAreas').mockResolvedValue([]);
      vi.spyOn(catalogoSabService, 'listarPuestos').mockResolvedValue([{ id: 41, nombre: 'Asesor de servicio', activo: true }]);
    }

    it('edita un destino: el formulario trae sus datos y guarda el destino completo', async () => {
      prepararEdicion();
      const editar = vi.spyOn(destinosService, 'editar').mockResolvedValue({ ...destino({ diasParaCompletar: 15 }), empleadosNuevos: 0 });
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Editar Marca Volkswagen' }));
      const panel = await screen.findByRole('dialog', { name: 'Editar destino' });
      expect(within(panel).getByLabelText(/Dirigido a/)).toHaveValue('MARCA');
      await waitFor(() => expect(within(panel).getByLabelText(/^Marca/)).toHaveValue('21'));
      expect(within(panel).getByLabelText('Hasta')).toHaveValue('puesto');
      expect(within(panel).getByLabelText('Días para completarlo')).toHaveValue('30');
      fireEvent.change(within(panel).getByLabelText('Días para completarlo'), { target: { value: '15' } });
      fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

      await waitFor(() => expect(editar).toHaveBeenCalledWith('d1', { tipo: 'MARCA', marcaId: 21, puestoId: 41, diasParaCompletar: 15 }));
      await waitFor(() => expect(useToastStore.getState().toasts.map((t) => t.texto)).toContain('Destino actualizado'));
    });

    it('si con el cambio alguien deja de recibir el curso, pide confirmarlo y vuelve a guardar con la confirmación', async () => {
      prepararEdicion('PUBLICADO');
      const editar = vi
        .spyOn(destinosService, 'editar')
        .mockRejectedValueOnce({ statusCode: 409, code: 'DESTINO_QUITA_EMPLEADOS', message: 'x', detalle: { salen: 3, entran: 1 } })
        .mockResolvedValue({ ...destino({}), empleadosNuevos: 1 });
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'Destinos' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Editar Marca Volkswagen' }));
      const panel = await screen.findByRole('dialog', { name: 'Editar destino' });
      await waitFor(() => expect(within(panel).getByLabelText(/^Marca/)).toHaveValue('21'));
      fireEvent.change(within(panel).getByLabelText('Hasta'), { target: { value: 'ninguno' } });
      fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

      const confirmacion = await screen.findByRole('dialog', { name: '3 empleados dejan de recibir el curso' });
      expect(within(confirmacion).getByText(/Conservan su avance y sus certificados/)).toBeInTheDocument();
      expect(within(confirmacion).getByText(/A 1 empleado nuevo le llega el curso/)).toBeInTheDocument();
      fireEvent.click(within(confirmacion).getByRole('button', { name: 'Guardar cambios' }));

      await waitFor(() => expect(editar).toHaveBeenLastCalledWith('d1', { tipo: 'MARCA', marcaId: 21, diasParaCompletar: 30, confirmarSalida: true }));
      await waitFor(() => expect(useToastStore.getState().toasts.map((t) => t.texto)).toContain('Destino actualizado: llegó a 1 empleado nuevo'));
    });

    it('a quién llega: fecha en que lo recibió, fecha límite, vencidos y por qué destino', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ estado: 'PUBLICADO', publicadoEn: '2026-10-01T15:00:00Z' }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([destino({})]);
      vi.spyOn(destinosService, 'listarAsignados').mockResolvedValue({
        data: [
          {
            sabUsuarioId: 501,
            nombres: 'Luis',
            apellidoPaterno: 'Mora',
            apellidoMaterno: null,
            numeroEmpleado: 'VW-9',
            sucursal: 'VW Oaxaca',
            empresa: 'Grupo Bonn',
            puesto: 'Asesor de servicio',
            area: 'Servicio',
            asignadoEn: '2026-09-01T15:00:00Z',
            fechaLimite: '2026-10-01',
            destinoIds: ['d1'],
          },
          {
            sabUsuarioId: 502,
            nombres: 'Ana',
            apellidoPaterno: 'Ruiz',
            apellidoMaterno: null,
            numeroEmpleado: 'VW-10',
            sucursal: 'VW Oaxaca',
            empresa: 'Grupo Bonn',
            puesto: 'Asesor de servicio',
            area: 'Servicio',
            asignadoEn: '2026-10-10T15:00:00Z',
            fechaLimite: '2999-11-09',
            destinoIds: ['d1'],
          },
        ],
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
      });
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'A quién llega' }));
      const filas = within(await screen.findByRole('table', { name: 'Empleados que reciben el curso' })).getAllByRole('row');
      expect(within(filas[1]).getByText('Luis Mora')).toBeInTheDocument();
      expect(within(filas[1]).getByText('1 sep 2026')).toBeInTheDocument();
      expect(within(filas[1]).getByText('Venció el 1 oct 2026')).toBeInTheDocument();
      expect(within(filas[1]).getByText('Marca Volkswagen · Puesto: Asesor de servicio')).toBeInTheDocument();
      expect(within(filas[2]).getByText('9 nov 2999')).toBeInTheDocument();
    });

    it('un borrador todavía no llega a nadie y no pide la lista', async () => {
      conSesion({ rol: 'SUPERUSUARIO' });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(destinosService, 'listar').mockResolvedValue([]);
      const asignados = vi.spyOn(destinosService, 'listarAsignados');
      abrir();

      fireEvent.click(await screen.findByRole('tab', { name: 'A quién llega' }));
      expect(await screen.findByText('Todavía no llega a nadie')).toBeInTheDocument();
      expect(asignados).not.toHaveBeenCalled();
    });
  });

  describe('evaluaciones', () => {
    it('muestra la evaluación de un tema al final de sus materiales y la final al cierre del plan, con lo que les falta', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      vi.spyOn(evaluacionesService, 'listar').mockResolvedValue([
        evaluacion({ id: 'e2', temaId: 't1', titulo: 'Repaso de introducción', preguntasActivas: 3, maxIntentos: 2 }),
        evaluacion({ preguntasActivas: 4, preguntasPorIntento: 6, tiempoLimiteMinutos: 20 }),
      ]);
      abrir();

      const repaso = await screen.findByRole('link', { name: 'Repaso de introducción' });
      expect(repaso).toHaveAttribute('href', '/cursos/c1/evaluaciones/e2');
      expect(screen.getByText('Evaluación del tema · 3 preguntas · 2 intentos')).toBeInTheDocument();
      //el tema con evaluacion ya no ofrece agregar otra; el que no tiene, si
      expect(screen.queryByRole('button', { name: 'Agregar evaluación al tema 1' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Agregar evaluación al tema 2' })).toBeInTheDocument();

      const final = screen.getByRole('region', { name: 'Evaluación final' });
      expect(within(final).getByText('Evaluación final · 4 preguntas · 6 por intento · 20 min')).toBeInTheDocument();
      expect(within(final).getByText('Faltan 2 preguntas')).toBeInTheDocument();
    });

    it('sin evaluación final avisa que falta para publicar; al crearla abre su editor', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const crearFinal = vi.spyOn(evaluacionesService, 'crearFinal').mockResolvedValue({ ...evaluacion({ id: 'e9' }), instrucciones: null, preguntas: [] });
      abrir();

      const final = await screen.findByRole('region', { name: 'Evaluación final' });
      expect(within(final).getByText('Falta para publicar')).toBeInTheDocument();
      fireEvent.click(within(final).getByRole('button', { name: 'Crear evaluación final' }));

      const panel = screen.getByRole('dialog', { name: 'Nueva evaluación final' });
      expect(within(panel).getByLabelText(/Título/)).toHaveValue('Evaluación final');
      fireEvent.change(within(panel).getByLabelText('Máximo de intentos'), { target: { value: '3' } });
      fireEvent.click(within(panel).getByRole('button', { name: 'Crear evaluación' }));

      await waitFor(() =>
        expect(crearFinal).toHaveBeenCalledWith('c1', {
          titulo: 'Evaluación final',
          instrucciones: null,
          tiempoLimiteMinutos: null,
          maxIntentos: 3,
          preguntasPorIntento: null,
        }),
      );
      expect(await screen.findByText('Editor de la evaluación')).toBeInTheDocument();
    });

    it('agrega la evaluación de un tema con un título que lo nombra', async () => {
      conSesion({ permisos: ['CURSOS_GESTIONAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso());
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      const crearDeTema = vi
        .spyOn(evaluacionesService, 'crearDeTema')
        .mockResolvedValue({ ...evaluacion({ id: 'e3', temaId: 't2' }), instrucciones: null, preguntas: [] });
      abrir();

      fireEvent.click(await screen.findByRole('button', { name: 'Agregar evaluación al tema 2' }));
      const panel = screen.getByRole('dialog', { name: 'Nueva evaluación del tema' });
      fireEvent.change(within(panel).getByLabelText('Tiempo límite (minutos)'), { target: { value: '0' } });
      fireEvent.click(within(panel).getByRole('button', { name: 'Crear evaluación' }));
      expect(await within(panel).findByText('Escribe de 1 a 600 minutos, o déjalo vacío.')).toBeInTheDocument();
      expect(crearDeTema).not.toHaveBeenCalled();

      fireEvent.change(within(panel).getByLabelText('Tiempo límite (minutos)'), { target: { value: '15' } });
      fireEvent.click(within(panel).getByRole('button', { name: 'Crear evaluación' }));
      await waitFor(() =>
        expect(crearDeTema).toHaveBeenCalledWith('t2', expect.objectContaining({ titulo: 'Evaluación: Equipo de protección', tiempoLimiteMinutos: 15 })),
      );
    });

    it('sin permiso de edición muestra la final sin el botón para crearla', async () => {
      conSesion({ permisos: ['CURSOS_PUBLICAR'] });
      vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso({ puedeEditar: false }));
      vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue(temas());
      abrir();

      const final = await screen.findByRole('region', { name: 'Evaluación final' });
      expect(within(final).queryByRole('button')).not.toBeInTheDocument();
    });
  });
});
