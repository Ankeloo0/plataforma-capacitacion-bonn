import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { conSesion } from '../../../test/sesion';
import { contenidoService } from '../../cursos/services/contenido.service';
import { cursosService } from '../../cursos/services/cursos.service';
import type { Curso } from '../../cursos/types/cursos.types';
import { evaluacionesService } from '../services/evaluaciones.service';
import type { Evaluacion, Pregunta } from '../types/evaluaciones.types';
import { EditorEvaluacionPage } from './EditorEvaluacionPage';

const curso = (datos: Partial<Curso> = {}): Curso => ({
  id: 'c1',
  titulo: 'Recepción del vehículo',
  descripcion: null,
  portadaUrl: null,
  duracionHoras: 1,
  esObligatorio: false,
  fechaLimite: null,
  calificacionMinima: 80,
  estado: 'BORRADOR',
  publicadoEn: null,
  puedeEditar: true,
  puedePublicar: true,
  puedeArchivar: false,
  puedeEliminar: true,
  creadoEn: '2026-10-08T15:00:00Z',
  creadoPor: 'Juan Pérez',
  actualizadoEn: '2026-10-08T15:00:00Z',
  actualizadoPor: null,
  ...datos,
});

const pregunta = (datos: Partial<Pregunta> = {}): Pregunta => ({
  id: 'p1',
  evaluacionId: 'e1',
  tipo: 'UNICA',
  enunciado: '¿Qué se revisa primero?',
  activo: true,
  enUso: false,
  actualizadoEn: '2026-10-19T15:00:00.123Z',
  opciones: [
    { id: 'o1', texto: 'Los niveles de aceite', esCorrecta: false },
    { id: 'o2', texto: 'La carrocería con el cliente', esCorrecta: true },
  ],
  ...datos,
});

const evaluacion = (datos: Partial<Evaluacion> = {}): Evaluacion => ({
  id: 'e1',
  cursoId: 'c1',
  temaId: null,
  titulo: 'Evaluación final',
  instrucciones: null,
  tiempoLimiteMinutos: 20,
  maxIntentos: null,
  preguntasPorIntento: null,
  preguntasActivas: 1,
  actualizadoEn: '2026-10-19T15:00:00.123Z',
  preguntas: [pregunta()],
  ...datos,
});

function abrir(datosCurso: Partial<Curso> = {}, datosEvaluacion: Partial<Evaluacion> = {}) {
  vi.spyOn(cursosService, 'obtener').mockResolvedValue(curso(datosCurso));
  vi.spyOn(contenidoService, 'listarTemas').mockResolvedValue([
    { id: 't1', cursoId: 'c1', titulo: 'Bienvenida', descripcion: null, orden: 1, activo: true, actualizadoEn: '', materiales: [] },
  ]);
  const obtener = vi.spyOn(evaluacionesService, 'obtener').mockResolvedValue(evaluacion(datosEvaluacion));
  const router = createMemoryRouter(
    [
      { path: '/cursos/:id/evaluaciones/:evaluacionId', element: <EditorEvaluacionPage /> },
      { path: '/cursos/:id/editar', element: <p>Editor del curso</p> },
    ],
    { initialEntries: ['/cursos/c1/evaluaciones/e1'] },
  );
  render(<RouterProvider router={router} />);
  return { obtener };
}

describe('Editor de una evaluación', () => {
  beforeEach(() => conSesion({ permisos: ['CURSOS_GESTIONAR'] }));
  afterEach(() => vi.restoreAllMocks());

  it('muestra sus datos y cada pregunta con su tipo y la opción correcta marcada con texto', async () => {
    abrir({}, { preguntas: [pregunta(), pregunta({ id: 'p2', tipo: 'MULTIPLE', enunciado: 'Selecciona los documentos', activo: false })] });

    expect(await screen.findByRole('heading', { level: 1, name: 'Evaluación final' })).toBeInTheDocument();
    expect(screen.getByText('1 pregunta · 20 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recepción del vehículo' })).toHaveAttribute('href', '/cursos/c1/editar');

    const preguntas = screen.getByRole('list', { name: 'Preguntas' });
    expect(within(preguntas).getByText('Pregunta 1 · Respuesta única')).toBeInTheDocument();
    expect(within(preguntas).getByText('Pregunta 2 · Respuesta múltiple')).toBeInTheDocument();
    expect(within(preguntas).getByText('Desactivada')).toBeInTheDocument();
    const opciones = within(preguntas).getByRole('list', { name: 'Opciones de la pregunta 1' });
    const correcta = within(opciones).getByText('La carrocería con el cliente').closest('li')!;
    expect(within(correcta).getByText('Correcta')).toBeInTheDocument();
  });

  it('agrega una pregunta de respuesta única: marcar una opción desmarca la otra', async () => {
    const { obtener } = abrir();
    const crear = vi.spyOn(evaluacionesService, 'crearPregunta').mockResolvedValue(pregunta());

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar pregunta' }));
    const panel = screen.getByRole('dialog', { name: 'Nueva pregunta' });
    fireEvent.change(within(panel).getByLabelText(/Pregunta/), { target: { value: '¿Cuándo se firma la orden?' } });
    fireEvent.change(within(panel).getByLabelText('Texto de la opción 1'), { target: { value: 'Al recibir el vehículo' } });
    fireEvent.change(within(panel).getByLabelText('Texto de la opción 2'), { target: { value: 'Al entregarlo' } });

    //sin correcta no se guarda
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar pregunta' }));
    expect(await within(panel).findByText('Marca la opción correcta.')).toBeInTheDocument();
    expect(crear).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByLabelText('La opción 2 es correcta'));
    fireEvent.click(within(panel).getByLabelText('La opción 1 es correcta'));
    expect(within(panel).getByLabelText('La opción 2 es correcta')).not.toBeChecked();
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar pregunta' }));

    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith('e1', {
        tipo: 'UNICA',
        enunciado: '¿Cuándo se firma la orden?',
        opciones: [
          { texto: 'Al recibir el vehículo', esCorrecta: true },
          { texto: 'Al entregarlo', esCorrecta: false },
        ],
      }),
    );
    await waitFor(() => expect(obtener).toHaveBeenCalledTimes(2));
  });

  it('en respuesta múltiple marca varias, agrega opciones y no repite textos', async () => {
    abrir();
    const crear = vi.spyOn(evaluacionesService, 'crearPregunta').mockResolvedValue(pregunta());

    fireEvent.click(await screen.findByRole('button', { name: 'Agregar pregunta' }));
    const panel = screen.getByRole('dialog', { name: 'Nueva pregunta' });
    fireEvent.click(within(panel).getByLabelText(/Respuesta múltiple/));
    fireEvent.change(within(panel).getByLabelText(/Pregunta/), { target: { value: 'Selecciona los documentos' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar opción' }));
    fireEvent.change(within(panel).getByLabelText('Texto de la opción 1'), { target: { value: 'Inventario' } });
    fireEvent.change(within(panel).getByLabelText('Texto de la opción 2'), { target: { value: 'Firma' } });
    fireEvent.change(within(panel).getByLabelText('Texto de la opción 3'), { target: { value: 'firma' } });
    fireEvent.click(within(panel).getByLabelText('La opción 1 es correcta'));
    fireEvent.click(within(panel).getByLabelText('La opción 2 es correcta'));
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar pregunta' }));
    expect(await within(panel).findByText('Otra opción ya tiene este texto.')).toBeInTheDocument();

    fireEvent.change(within(panel).getByLabelText('Texto de la opción 3'), { target: { value: 'Factura' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Agregar pregunta' }));
    await waitFor(() =>
      expect(crear).toHaveBeenCalledWith('e1', {
        tipo: 'MULTIPLE',
        enunciado: 'Selecciona los documentos',
        opciones: [
          { texto: 'Inventario', esCorrecta: true },
          { texto: 'Firma', esCorrecta: true },
          { texto: 'Factura', esCorrecta: false },
        ],
      }),
    );
  });

  it('edita una pregunta con el actualizadoEn que leyó', async () => {
    abrir();
    const actualizar = vi.spyOn(evaluacionesService, 'actualizarPregunta').mockResolvedValue(pregunta());

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de la pregunta 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar pregunta' }));
    const panel = screen.getByRole('dialog', { name: 'Editar pregunta' });
    expect(within(panel).getByLabelText('La opción 2 es correcta')).toBeChecked();
    fireEvent.change(within(panel).getByLabelText(/Pregunta/), { target: { value: '¿Qué revisas primero?' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() =>
      expect(actualizar).toHaveBeenCalledWith('p1', expect.objectContaining({ enunciado: '¿Qué revisas primero?' }), '2026-10-19T15:00:00.123Z'),
    );
  });

  it('si desactivar la última pregunta de un curso publicado falla, lo avisa con la opción de recargar', async () => {
    abrir({ estado: 'PUBLICADO' });
    vi.spyOn(evaluacionesService, 'cambiarActivoPregunta').mockRejectedValue({
      statusCode: 422,
      code: 'EVALUACION_EN_USO',
      message: 'El curso ya se publicó: la evaluación debe conservar al menos una pregunta activa.',
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de la pregunta 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desactivar' }));
    expect(await screen.findByText(/debe conservar al menos una pregunta activa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
    //la final de un curso publicado no se elimina
    expect(screen.queryByRole('button', { name: 'Más acciones de la evaluación' })).not.toBeInTheDocument();
  });

  it('elimina la evaluación de un tema y vuelve al curso', async () => {
    abrir({}, { temaId: 't1', titulo: 'Repaso' });
    const eliminar = vi.spyOn(evaluacionesService, 'eliminar').mockResolvedValue();

    expect(await screen.findByText('Tema 1: Bienvenida')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones de la evaluación' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar evaluación' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Eliminar la evaluación?' });
    expect(within(dialogo).getByText('Se elimina también su pregunta. No se puede deshacer.')).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar evaluación' }));

    await waitFor(() => expect(eliminar).toHaveBeenCalledWith('e1'));
    expect(await screen.findByText('Editor del curso')).toBeInTheDocument();
  });

  it('sin permiso de edición solo la consulta', async () => {
    abrir({ puedeEditar: false });
    expect(await screen.findByText('Solo consulta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar pregunta' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acciones de la pregunta 1' })).not.toBeInTheDocument();
  });

  it('sin preguntas invita a agregar la primera', async () => {
    abrir({}, { preguntas: [], preguntasActivas: 0 });
    expect(await screen.findByText('Esta evaluación todavía no tiene preguntas')).toBeInTheDocument();
    expect(screen.getByText('Sin preguntas')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar pregunta' })).toBeInTheDocument();
  });
});
