import { CircleCheck, CircleDashed, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react';
import { AnilloAvance } from '../../../components/ui/AnilloAvance';
import type { FiltrosMisCursos } from '../../aprendizaje/types/aprendizaje.types';
import styles from './HeroEmpleado.module.css';

export interface ConteosEmpleado {
  obligatorios: number;
  obligatoriosPendientes: number;
  enProceso: number;
  porVencer: number;
  completados: number;
}

interface HeroEmpleadoProps {
  nombre: string;
  //puesto, sucursal y empresa
  alcance: string | null;
  //"Tienes 2 cursos obligatorios pendientes..."
  resumen: string | null;
  conteos: ConteosEmpleado | null;
  alFiltrar: (filtro: FiltrosMisCursos['filtro']) => void;
}

const INDICADORES: { filtro: FiltrosMisCursos['filtro']; clave: keyof ConteosEmpleado; etiqueta: string; icono: LucideIcon }[] = [
  { filtro: 'enProceso', clave: 'enProceso', etiqueta: 'En proceso', icono: CircleDashed },
  { filtro: 'porVencer', clave: 'porVencer', etiqueta: 'Por vencer', icono: TriangleAlert },
  { filtro: 'completados', clave: 'completados', etiqueta: 'Completados', icono: CircleCheck },
];

// Saludo del empleado en azul noche: lo obligatorio que lleva cumplido y atajos a sus cursos
export function HeroEmpleado({ nombre, alcance, resumen, conteos, alFiltrar }: HeroEmpleadoProps) {
  const cumplidos = conteos ? conteos.obligatorios - conteos.obligatoriosPendientes : 0;
  const conObligatorios = conteos !== null && conteos.obligatorios > 0;

  return (
    <header className={styles.hero}>
      <div className={styles.texto}>
        <span className={styles.chip}>
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
          Mi capacitación
        </span>
        <h1 className={styles.titular}>
          Hola, <em>{nombre}</em>
        </h1>
        {alcance && <p className={styles.alcance}>{alcance}</p>}
        {resumen && <p className={styles.resumen}>{resumen}</p>}
      </div>

      {conteos && (
        <div className={styles.lado}>
          {conObligatorios && (
            <div className={styles.anillo}>
              <AnilloAvance
                valor={(cumplidos / conteos.obligatorios) * 100}
                etiqueta="Cursos obligatorios completados"
                leyenda="Obligatorios"
                tono="noche"
              />
              <span className={`${styles.pieAnillo} cifras-tabulares`}>
                {cumplidos} de {conteos.obligatorios} completados
              </span>
            </div>
          )}
          <ul className={styles.indicadores} aria-label="Mis cursos por estado">
            {INDICADORES.map(({ filtro, clave, etiqueta, icono: Icono }) => (
              <li key={filtro}>
                <button type="button" className={styles.indicador} onClick={() => alFiltrar(filtro)}>
                  <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className={styles.cifra}>{conteos[clave]}</span>
                  <span className={styles.etiqueta}>{etiqueta}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
