import type { MiCurso } from '../types/aprendizaje.types';
import { accionDelCurso, fechaLimiteVigente, resumenDelCurso } from './miCurso';

const curso = (cambios: Partial<MiCurso>): MiCurso => ({
  id: 'c1',
  titulo: 'Curso',
  descripcion: null,
  portadaUrl: null,
  duracionHoras: 1,
  esObligatorio: false,
  fechaLimite: '2026-12-15',
  asignadoEn: null,
  temas: 4,
  temasCompletados: 0,
  avance: 0,
  estado: 'NO_INICIADO',
  ...cambios,
});

describe('Estado del curso del empleado', () => {
  it('la accion es iniciar, continuar o ver segun su avance', () => {
    expect(accionDelCurso(curso({}))).toBe('Iniciar');
    expect(accionDelCurso(curso({ avance: 30, estado: 'EN_PROCESO' }))).toBe('Continuar');
    expect(accionDelCurso(curso({ avance: 100, estado: 'COMPLETADO' }))).toBe('Ver curso');
  });

  it('el pie dice lo que falta, el certificado o la asignacion', () => {
    expect(resumenDelCurso(curso({}))).toBe('Asignado');
    expect(resumenDelCurso(curso({ avance: 50, temasCompletados: 2, estado: 'EN_PROCESO' }))).toBe('2 de 4 temas pendientes');
    expect(resumenDelCurso(curso({ avance: 90, temas: 1, temasCompletados: 0, estado: 'EN_PROCESO' }))).toBe('1 de 1 tema pendiente');
    expect(resumenDelCurso(curso({ avance: 90, temasCompletados: 4, estado: 'EN_PROCESO' }))).toBe('Todos los temas completados');
    expect(resumenDelCurso(curso({ avance: 100, estado: 'COMPLETADO' }))).toBe('Certificado en Mis certificados');
  });

  it('un curso completado ya no tiene fecha limite', () => {
    expect(fechaLimiteVigente(curso({}))).toBe('2026-12-15');
    expect(fechaLimiteVigente(curso({ estado: 'COMPLETADO' }))).toBeNull();
  });
});
