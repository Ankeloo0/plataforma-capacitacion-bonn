import { fechaDia } from '../../../utils/formato';
import type { FilasPorLista, TipoLista } from '../types/dashboard.types';
import { cifra, plural, porcentaje } from './cifras';

//que es cada fila: decide si lleva las iniciales de la persona o el icono del curso, la evaluacion o el material
export type TipoFila = 'persona' | 'curso' | 'evaluacion' | 'material';

//una fila de cualquier lista: lo principal (con enlace si se puede abrir), su contexto y la cifra que la ordena
export interface FilaLista {
  id: string;
  tipo: TipoFila;
  principal: string;
  enlace: string | null;
  secundario: string;
  valor: string;
  detalle: string;
  //0 a 100 cuando la cifra es un porcentaje: se dibuja tambien como barra
  avance?: number | null;
}

//a donde lleva cada fila; sin el permiso, la fila no es enlace
export interface Enlaces {
  empleado: (id: string) => string | null;
  curso: (id: string) => string | null;
}

interface DefinicionLista<T extends TipoLista> {
  titulo: string;
  //para la paginacion: "de 12 empleados"
  plural: string;
  //el lugar de cada fila solo se numera cuando la lista es un reconocimiento
  ranking?: boolean;
  nota: string;
  vacio: string;
  filas: (datos: FilasPorLista[T], enlaces: Enlaces) => FilaLista[];
}

const pct = (parte: number, total: number) => cifra(porcentaje({ parte, total }), ' %');

export const LISTAS: { [T in TipoLista]: DefinicionLista<T> } = {
  'por-vencer': {
    titulo: 'Cursos por vencer',
    plural: 'cursos',
    nota: 'A la fecha de hoy · próximos días',
    vacio: 'Ningún curso vence en los próximos días.',
    filas: (datos, enlaces) =>
      datos.map((c) => ({
        id: c.id,
        tipo: 'curso',
        principal: c.titulo,
        enlace: enlaces.curso(c.id),
        secundario: `Vence el ${fechaDia(c.venceEl)}`,
        valor: cifra(c.empleados),
        detalle: c.empleados === 1 ? 'empleado por completar' : 'empleados por completar',
      })),
  },
  rezagados: {
    titulo: 'Empleados rezagados',
    plural: 'empleados',
    nota: 'A la fecha de hoy · obligatorios',
    vacio: 'Nadie tiene obligatorios vencidos ni sin iniciar.',
    filas: (datos, enlaces) =>
      datos.map((e) => ({
        id: String(e.sabUsuarioId),
        tipo: 'persona',
        principal: e.nombre,
        enlace: enlaces.empleado(String(e.sabUsuarioId)),
        secundario: [e.puesto, e.sucursal].filter(Boolean).join(' · '),
        valor: cifra(e.vencidas + e.sinIniciar),
        detalle: [e.vencidas > 0 && plural(e.vencidas, 'vencida', 'vencidas'), e.sinIniciar > 0 && `${e.sinIniciar} sin iniciar`].filter(Boolean).join(' · '),
      })),
  },
  'mayor-avance': {
    titulo: 'Empleados con mayor avance',
    plural: 'empleados',
    ranking: true,
    nota: 'A la fecha de hoy · para reconocer',
    vacio: 'Todavía nadie tiene avance en sus cursos.',
    filas: (datos, enlaces) =>
      datos.map((e) => ({
        id: String(e.sabUsuarioId),
        tipo: 'persona',
        principal: e.nombre,
        enlace: enlaces.empleado(String(e.sabUsuarioId)),
        secundario: [e.puesto, e.sucursal].filter(Boolean).join(' · '),
        valor: cifra(e.avance, ' %'),
        avance: e.avance,
        detalle: `promedio de ${plural(e.cursos, 'curso', 'cursos')}`,
      })),
  },
  'menor-finalizacion': {
    titulo: 'Cursos con menor finalización',
    plural: 'cursos',
    nota: 'A la fecha de hoy · 5 asignaciones o más',
    vacio: 'Ningún curso tiene todavía 5 asignaciones.',
    filas: (datos, enlaces) =>
      datos.map((c) => ({
        id: c.id,
        tipo: 'curso',
        principal: c.titulo,
        enlace: enlaces.curso(c.id),
        secundario: `${cifra(c.completadas)} de ${plural(c.asignadas, 'asignación completada', 'asignaciones completadas')}`,
        valor: pct(c.completadas, c.asignadas),
        avance: porcentaje({ parte: c.completadas, total: c.asignadas }),
        detalle: 'completado',
      })),
  },
  abandono: {
    titulo: 'Cursos con mayor abandono',
    plural: 'cursos',
    nota: 'A la fecha de hoy · 30 días sin actividad',
    vacio: 'Nadie ha dejado un curso a medias por más de 30 días.',
    filas: (datos, enlaces) =>
      datos.map((c) => ({
        id: c.id,
        tipo: 'curso',
        principal: c.titulo,
        enlace: enlaces.curso(c.id),
        secundario: `${cifra(c.abandonadas)} de ${cifra(c.enProceso)} en proceso sin actividad`,
        valor: pct(c.abandonadas, c.enProceso),
        avance: porcentaje({ parte: c.abandonadas, total: c.enProceso }),
        detalle: 'abandono',
      })),
  },
  reprobacion: {
    titulo: 'Evaluaciones con más reprobación',
    plural: 'evaluaciones',
    nota: 'En el periodo · 5 intentos o más',
    vacio: 'Ninguna evaluación tiene reprobados con 5 intentos o más en el periodo.',
    filas: (datos) =>
      datos.map((e) => ({
        id: e.id,
        tipo: 'evaluacion',
        principal: e.titulo,
        enlace: null,
        secundario: e.intentosParaAprobar === null ? e.curso : `${e.curso} · se aprueba en ${cifra(Math.round(e.intentosParaAprobar * 10) / 10)} intentos`,
        valor: pct(e.reprobados, e.intentos),
        avance: porcentaje({ parte: e.reprobados, total: e.intentos }),
        detalle: `${cifra(e.reprobados)} de ${plural(e.intentos, 'intento', 'intentos')}`,
      })),
  },
  consultados: {
    titulo: 'Contenidos más consultados',
    plural: 'contenidos',
    nota: 'Acumulado',
    vacio: 'Todavía nadie ha consultado materiales.',
    filas: (datos) =>
      datos.map((m) => ({
        id: m.id,
        tipo: 'material',
        principal: m.titulo,
        enlace: null,
        secundario: m.curso,
        valor: cifra(m.consultas),
        detalle: `consultas de ${plural(m.empleados, 'empleado', 'empleados')}`,
      })),
  },
};
