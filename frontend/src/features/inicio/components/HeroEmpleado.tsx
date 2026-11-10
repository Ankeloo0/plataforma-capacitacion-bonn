import { Award, CircleCheck, CircleDashed, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { AnilloAvance } from '../../../components/ui/AnilloAvance';
import { fechaDia } from '../../../utils/formato';
import type { FiltrosMisCursos, ResumenEmpleado } from '../../aprendizaje/types/aprendizaje.types';
import styles from './HeroEmpleado.module.css';

interface HeroEmpleadoProps {
  nombre: string;
  //puesto, sucursal y empresa
  alcance: string | null;
  resumen: ResumenEmpleado | null;
  alFiltrar: (filtro: FiltrosMisCursos['filtro']) => void;
}

const INDICADORES: { filtro: FiltrosMisCursos['filtro']; clave: 'enProceso' | 'porVencer' | 'completados'; etiqueta: string; icono: LucideIcon }[] = [
  { filtro: 'enProceso', clave: 'enProceso', etiqueta: 'En proceso', icono: CircleDashed },
  { filtro: 'porVencer', clave: 'porVencer', etiqueta: 'Por vencer', icono: TriangleAlert },
  { filtro: 'completados', clave: 'completados', etiqueta: 'Completados', icono: CircleCheck },
];

// Saludo del empleado en azul noche: lo obligatorio que lleva cumplido y atajos a sus cursos
export function HeroEmpleado({ nombre, alcance, resumen, alFiltrar }: HeroEmpleadoProps) {
  const conteos = resumen;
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
        {resumen && <p className={styles.resumen}>{textoObligatorios(resumen)}</p>}
        {resumen && resumen.certificados > 0 && (
          <Link to="/mis-certificados" className={styles.logros}>
            <Award size={18} strokeWidth={1.75} aria-hidden="true" />
            <span className="cifras-tabulares">
              {resumen.certificados === 1 ? '1 certificado' : `${resumen.certificados} certificados`} · {resumen.horas} h de capacitación
            </span>
          </Link>
        )}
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

//"Tienes 2 cursos obligatorios pendientes. El más próximo vence el 12 oct 2026."
function textoObligatorios({ obligatoriosPendientes: total, proximoVencimiento: proximo }: ResumenEmpleado): string {
  if (total === 0) return 'No tienes cursos obligatorios pendientes.';
  const cuantos = total === 1 ? 'Tienes 1 curso obligatorio pendiente.' : `Tienes ${total} cursos obligatorios pendientes.`;
  if (!proximo) return cuantos;
  if (proximo.vencido) return `${cuantos} Uno venció el ${fechaDia(proximo.fecha)}.`;
  return `${cuantos} ${total === 1 ? 'Vence' : 'El más próximo vence'} el ${fechaDia(proximo.fecha)}.`;
}
